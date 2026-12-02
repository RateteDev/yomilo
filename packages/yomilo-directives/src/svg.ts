import { defineDirective } from "@yomilo/core";

export const svg = defineDirective({
  name: "svg",
  content: "svg",
  id: "svg",
  attributes: {
    alt: { type: "string" },
    caption: { type: "string" },
    zoom: { type: "boolean" },
  },
});
