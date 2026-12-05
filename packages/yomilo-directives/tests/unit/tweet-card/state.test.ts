import { expect, test } from "bun:test";
import { checkTweetState, type TweetState } from "../../../src/tweet-card/state.ts";

const reference = (value: string) => ({ type: "reference", reference: value }) as const;
const unsafe = reference("javascript:alert(1)");

function tweet(over: {
  profileHref?: string;
  avatar?: ReturnType<typeof reference>;
  delivery?: ReturnType<typeof reference>;
  poster?: ReturnType<typeof reference>;
}): TweetState {
  return {
    type: "available",
    value: {
      id: "1",
      author: {
        name: "投稿者",
        handle: "example",
        profileHref: over.profileHref ?? "https://x.com/example",
        avatar: over.avatar ?? null,
      },
      text: "取得したポスト",
      createdAt: { type: "original", value: "2026-10-12T15:04:05Z" },
      counts: {
        replies: null,
        reposts: null,
        likes: 3,
        quotes: null,
        views: null,
        bookmarks: null,
      },
      media: [
        {
          type: "video",
          delivery: over.delivery ?? reference("https://video.twimg.com/a.mp4"),
          alt: null,
          dimensions: null,
          poster: over.poster ?? null,
        },
      ],
    },
  };
}

test("a tweet with safe references is accepted", () => {
  expect(() => checkTweetState(tweet({}))).not.toThrow();
});

test("an unsafe reference in the profile, avatar, media or poster is rejected", () => {
  for (const state of [
    tweet({ profileHref: "/example" }),
    tweet({ avatar: unsafe }),
    tweet({ delivery: unsafe }),
    tweet({ poster: unsafe }),
  ]) {
    expect(() => checkTweetState(state)).toThrow("Unsafe delivery or metadata reference");
  }
});
