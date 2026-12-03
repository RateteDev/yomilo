import {
  checkMediaDelivery,
  checkSafeReference,
  type MediaDelivery,
  type MediaDimensions,
  type MediaKind,
} from "../media.ts";

export type TweetDateTime =
  | { readonly kind: "original"; readonly value: string }
  | { readonly kind: "unix-seconds"; readonly value: number }
  | { readonly kind: "unix-milliseconds"; readonly value: number };

export interface TweetAuthor {
  readonly name: string;
  readonly handle: string;
  readonly profileHref: string;
  readonly avatar: MediaDelivery | null;
}

export interface TweetCounts {
  readonly replies: number | null;
  readonly reposts: number | null;
  readonly likes: number | null;
  readonly quotes: number | null;
  readonly views: number | null;
  readonly bookmarks: number | null;
}

export interface TweetLink {
  readonly start: number;
  readonly end: number;
  readonly href: string;
}

export interface TweetMedia {
  readonly kind: MediaKind;
  readonly delivery: MediaDelivery;
  readonly alt: string | null;
  readonly dimensions: MediaDimensions | null;
  readonly poster: MediaDelivery | null;
}

export interface TweetData {
  readonly id: string;
  readonly author: TweetAuthor;
  readonly text: string;
  readonly createdAt: TweetDateTime;
  readonly counts: TweetCounts;
  readonly links: TweetLink[];
  readonly media: TweetMedia[];
}

export type TweetUnavailableReason =
  | { readonly kind: "missing" }
  | { readonly kind: "failed"; readonly value: { readonly message: string } };

export type TweetState =
  | { readonly state: "available"; readonly value: TweetData }
  | { readonly state: "unavailable"; readonly value: { readonly reason: TweetUnavailableReason } }
  | { readonly state: "not-requested" };

function startsCharacter(bytes: Uint8Array, offset: number): boolean {
  return offset === bytes.length || ((bytes[offset] as number) & 0xc0) !== 0x80;
}

export function checkTweetState(state: TweetState): void {
  if (state.state !== "available") return;
  const tweet = state.value;
  checkSafeReference(tweet.author.profileHref, true);
  if (tweet.author.avatar !== null) checkMediaDelivery(tweet.author.avatar, "image");
  const bytes = new TextEncoder().encode(tweet.text);
  let end = 0;
  for (const link of tweet.links) {
    if (
      link.start < end ||
      link.start >= link.end ||
      link.end > bytes.length ||
      !startsCharacter(bytes, link.start) ||
      !startsCharacter(bytes, link.end)
    ) {
      throw new Error(
        "Tweet links must have ordered, nonoverlapping UTF-8 byte ranges within the original text",
      );
    }
    checkSafeReference(link.href, true);
    end = link.end;
  }
  for (const media of tweet.media) {
    if (
      media.dimensions !== null &&
      (media.dimensions.width === 0 || media.dimensions.height === 0)
    ) {
      throw new Error("Tweet media dimensions must be positive");
    }
    checkMediaDelivery(media.delivery, media.kind);
    if (media.poster !== null) checkMediaDelivery(media.poster, "image");
  }
}
