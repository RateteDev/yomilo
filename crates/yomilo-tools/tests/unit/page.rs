use yomilo_tools::{FetchState, MediaDelivery, PageFetch, check_page_fetch, interpret_page_title};

#[test]
fn title_and_icon_states_are_accepted_independently() {
    let cases = [
        (
            FetchState::Available("取得したタイトル".to_owned()),
            FetchState::Missing,
        ),
        (
            FetchState::Missing,
            FetchState::Available(MediaDelivery::Reference {
                reference: "https://example.com/icon.png".to_owned(),
            }),
        ),
        (
            FetchState::Failed {
                message: "Title fetch failed".to_owned(),
            },
            FetchState::NotRequested,
        ),
        (
            FetchState::NotRequested,
            FetchState::Failed {
                message: "Icon fetch failed".to_owned(),
            },
        ),
        (FetchState::NotRequested, FetchState::NotRequested),
    ];
    for (title, icon) in cases {
        let fetch = PageFetch { title, icon };
        assert_eq!(check_page_fetch(&fetch), Ok(()), "{fetch:?}");
    }
}

#[test]
fn available_icon_with_an_unsafe_reference_is_rejected() {
    let fetch = PageFetch {
        title: FetchState::NotRequested,
        icon: FetchState::Available(MediaDelivery::Reference {
            reference: "javascript:alert(1)".to_owned(),
        }),
    };
    assert!(check_page_fetch(&fetch).is_err());
}

#[test]
fn url_card_title_prefers_og_title_in_either_attribute_order_and_decodes_entities() {
    assert_eq!(
        interpret_page_title(
            r#"<title>Fallback</title><meta property="og:title" content="A &amp; B">"#
        ),
        Some("A & B".to_owned())
    );
    assert_eq!(
        interpret_page_title(r#"<META CONTENT='&#x3042;' NAME='og:title'>"#),
        Some("あ".to_owned())
    );
    assert_eq!(
        interpret_page_title("<title>\n  Page &lt;1&gt;  </title>"),
        Some("Page <1>".to_owned())
    );
    assert_eq!(interpret_page_title("<title>  </title>"), None);
    assert_eq!(interpret_page_title("<p>no title</p>"), None);
}
