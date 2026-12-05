import { defineDirective, type PrepareContext } from "@yomilo/core";
import { checkTweetState, type TweetState } from "./tweet-card/state.ts";

export type { FetchState } from "./fetch-state.ts";
export type {
  TweetAuthor,
  TweetCounts,
  TweetData,
  TweetDateTime,
  TweetMedia,
  TweetState,
} from "./tweet-card/state.ts";

export interface TweetHost {
  tweet(href: string): TweetState | Promise<TweetState>;
}

export const tweetCard = defineDirective({
  name: "tweet-card",
  content: "none",
  attributes: {
    href: { type: "url", required: true },
  },
  prepare: async ({ attributes }, { host }: PrepareContext<TweetHost>): Promise<TweetState> => {
    const state = await host.tweet(attributes.href);
    checkTweetState(state);
    return state;
  },
});
