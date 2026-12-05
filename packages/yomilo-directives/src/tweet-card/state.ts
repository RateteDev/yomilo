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
  readonly media: TweetMedia[];
}

export type TweetUnavailableReason =
  | { readonly kind: "missing" }
  | { readonly kind: "failed"; readonly value: { readonly message: string } };

export type TweetState =
  | { readonly state: "available"; readonly value: TweetData }
  | { readonly state: "unavailable"; readonly value: { readonly reason: TweetUnavailableReason } }
  | { readonly state: "not-requested" };

export function checkTweetState(state: TweetState): void {
  if (state.state !== "available") return;
  const tweet = state.value;
  checkSafeReference(tweet.author.profileHref, true);
  if (tweet.author.avatar !== null) checkMediaDelivery(tweet.author.avatar, "image");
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
