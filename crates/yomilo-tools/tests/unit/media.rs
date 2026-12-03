use yomilo_tools::{MediaDelivery, MediaKind, check_media_delivery};

#[test]
fn reference_and_embedded_deliveries_of_the_matching_kind_are_accepted() {
    let cases = [
        (
            MediaKind::Image,
            MediaDelivery::Reference {
                reference: "https://example.com/reference.png".to_owned(),
            },
        ),
        (
            MediaKind::Image,
            MediaDelivery::Embedded {
                media_type: "image/svg+xml".to_owned(),
                bytes: br#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>"#.to_vec(),
            },
        ),
        (
            MediaKind::Video,
            MediaDelivery::Reference {
                reference: "https://example.com/reference.mp4".to_owned(),
            },
        ),
        (
            MediaKind::Video,
            MediaDelivery::Embedded {
                media_type: "video/mp4".to_owned(),
                bytes: vec![0, 0, 0, 24, b'f', b't', b'y', b'p', b'i', b's', b'o', b'm'],
            },
        ),
    ];
    for (kind, delivery) in cases {
        assert_eq!(
            check_media_delivery(&delivery, kind),
            Ok(()),
            "{kind:?} {delivery:?}"
        );
    }
}

#[test]
fn embedded_media_type_of_another_kind_is_rejected() {
    let delivery = MediaDelivery::Embedded {
        media_type: "image/png".to_owned(),
        bytes: vec![0x89, b'P', b'N', b'G'],
    };
    assert!(check_media_delivery(&delivery, MediaKind::Video).is_err());
}

#[test]
fn delivery_reference_with_an_unsafe_scheme_is_rejected() {
    let delivery = MediaDelivery::Reference {
        reference: "javascript:alert(1)".to_owned(),
    };
    assert!(check_media_delivery(&delivery, MediaKind::Image).is_err());
}
