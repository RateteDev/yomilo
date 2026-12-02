import { defineDirective } from "@yomilo/core";

export const urlCard = defineDirective({
  name: "url-card",
  content: "none",
  attributes: {
    href: { type: "page", required: true },
  },
});
