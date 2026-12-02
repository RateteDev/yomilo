import { defineDirective } from "@yomilo/core";

export const tweetCard = defineDirective({
  name: "tweet-card",
  content: "none",
  attributes: {
    href: { type: "tweet", required: true },
  },
});
