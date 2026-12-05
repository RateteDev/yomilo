import type { FetchState } from "../fetch-state.ts";
import {
  checkMediaDelivery,
  checkSafeReference,
  type MediaDelivery,
  type MediaDimensions,
  type MediaKind,
} from "../media.ts";

export type TweetDateTime =
  | { readonly type: "original"; readonly value: string }
  | { readonly type: "unix-seconds"; readonly value: number }
  | { readonly type: "unix-milliseconds"; readonly value: number };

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
  readonly type: MediaKind;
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

export type TweetState = FetchState<TweetData>;

export function checkTweetState(state: TweetState): void {
  if (state.type !== "available") return;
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
    checkMediaDelivery(media.delivery, media.type);
    if (media.poster !== null) checkMediaDelivery(media.poster, "image");
  }
}
