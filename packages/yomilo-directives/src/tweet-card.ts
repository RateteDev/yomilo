import { defineDirective, type PrepareContext } from "@yomilo/core";
import { checkTweetState, parseTweetState, type TweetState } from "./tweet-card/state.ts";

export { interpretTweetResult } from "./tweet-card/interpret.ts";
export type {
  TweetAuthor,
  TweetCounts,
  TweetData,
  TweetDateTime,
  TweetLink,
  TweetMedia,
  TweetState,
  TweetUnavailableReason,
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
    const state = parseTweetState(await host.tweet(attributes.href));
    checkTweetState(state);
    return state;
  },
});
