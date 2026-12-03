use yomilo_tools::{
    MediaDelivery, MediaDimensions, MediaKind, TweetAuthor, TweetCounts, TweetData, TweetDateTime,
    TweetLink, TweetState, TweetUnavailableReason, check_tweet_state, interpret_tweet_result,
};

fn tweet(id: &str, created_at: TweetDateTime) -> TweetData {
    TweetData {
        id: id.to_owned(),
        author: TweetAuthor {
            name: "テスト投稿者".to_owned(),
            handle: "example".to_owned(),
            profile_href: "https://x.com/example".to_owned(),
            avatar: None,
        },
        text: "取得したポスト🌱".to_owned(),
        created_at,
        counts: TweetCounts {
            likes: Some(3),
            ..TweetCounts::default()
        },
        links: Vec::new(),
        media: Vec::new(),
    }
}

#[test]
fn every_tweet_state_and_source_datetime_form_is_accepted() {
    let states = [
        TweetState::Available(Box::new(tweet(
            "1",
            TweetDateTime::Original("2026-10-12T15:04:05Z".to_owned()),
        ))),
        TweetState::Available(Box::new(tweet(
            "2",
            TweetDateTime::UnixSeconds(1_600_000_000),
        ))),
        TweetState::Available(Box::new(tweet(
            "3",
            TweetDateTime::UnixMilliseconds(1_600_000_000_123),
        ))),
        TweetState::Unavailable {
            reason: TweetUnavailableReason::Missing,
        },
        TweetState::Unavailable {
            reason: TweetUnavailableReason::Failed {
                message: "Tweet fetch failed".to_owned(),
            },
        },
        TweetState::NotRequested,
    ];
    for state in states {
        assert_eq!(check_tweet_state(&state), Ok(()), "{state:?}");
    }
}

#[test]
fn tweet_links_with_overlapping_ranges_are_rejected() {
    let mut data = tweet("1", TweetDateTime::UnixSeconds(1_600_000_000));
    data.text = "link one two".to_owned();
    data.links = vec![
        TweetLink {
            start: 0,
            end: 8,
            href: "https://example.com/one".to_owned(),
        },
        TweetLink {
            start: 5,
            end: 12,
            href: "https://example.com/two".to_owned(),
        },
    ];
    assert!(check_tweet_state(&TweetState::Available(Box::new(data))).is_err());
}

#[test]
fn tweet_result_becomes_tweet_data_with_referenced_media() {
    let json = r#"{
        "id_str": "20",
        "text": "a &amp; b https://t.co/x https://t.co/m",
        "created_at": "2006-03-21T20:50:14.000Z",
        "favorite_count": 5,
        "entities": {
            "urls": [{"url": "https://t.co/x", "display_url": "example.com"}],
            "media": [{"url": "https://t.co/m"}]
        },
        "user": {
            "name": "jack",
            "screen_name": "jack",
            "profile_image_url_https": "https://pbs.twimg.com/a.jpg"
        },
        "mediaDetails": [
            {"type": "video", "media_url_https": "https://pbs.twimg.com/p.jpg",
             "original_info": {"width": 640, "height": 360}, "ext_alt_text": "代替"},
            {"type": "photo", "media_url_https": "https://pbs.twimg.com/q.jpg"}
        ]
    }"#;
    let TweetState::Available(tweet) = interpret_tweet_result("1", json) else {
        panic!("tweet should be available");
    };
    assert_eq!(tweet.id, "20");
    assert_eq!(tweet.text, "a & b example.com");
    assert_eq!(tweet.author.profile_href, "https://x.com/jack");
    assert_eq!(
        tweet.author.avatar,
        Some(MediaDelivery::Reference {
            reference: "https://pbs.twimg.com/a.jpg".to_owned()
        })
    );
    assert_eq!(
        tweet.created_at,
        TweetDateTime::Original("2006-03-21T20:50:14.000Z".to_owned())
    );
    assert_eq!(tweet.counts.likes, Some(5));
    assert_eq!(tweet.counts.replies, Some(0));
    assert_eq!(tweet.counts.reposts, None);
    assert_eq!(tweet.media.len(), 2);
    assert_eq!(tweet.media[0].kind, MediaKind::Image);
    assert_eq!(tweet.media[0].alt.as_deref(), Some("代替"));
    assert_eq!(
        tweet.media[0].dimensions,
        Some(MediaDimensions {
            width: 640,
            height: 360
        })
    );
    assert_eq!(tweet.media[1].dimensions, None);
}

#[test]
fn tweet_result_without_a_tweet_is_missing_and_broken_json_failed() {
    let missing = TweetState::Unavailable {
        reason: TweetUnavailableReason::Missing,
    };
    assert_eq!(
        interpret_tweet_result("1", r#"{"__typename":"TweetTombstone","user":{}}"#),
        missing
    );
    assert_eq!(interpret_tweet_result("1", "{}"), missing);
    assert!(matches!(
        interpret_tweet_result("1", "not json"),
        TweetState::Unavailable {
            reason: TweetUnavailableReason::Failed { .. }
        }
    ));
}
