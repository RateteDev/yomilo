import { defineDirective, type PrepareContext } from "@yomilo/core";
import type { TweetState } from "@yomilo/wasm";

export interface TweetHost {
  tweet(href: string): TweetState | Promise<TweetState>;
}

export const tweetCard = defineDirective({
  name: "tweet-card",
  content: "none",
  attributes: {
    href: { type: "url", required: true },
  },
  prepare: async (
    { attributes },
    { engine, host }: PrepareContext<TweetHost>,
  ): Promise<TweetState> => {
    const state = await host.tweet(attributes.href);
    engine.checkTweetState(state);
    return state;
  },
});
