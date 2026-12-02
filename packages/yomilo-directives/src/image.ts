import { defineDirective } from "@yomilo/core";

export const image = defineDirective({
  name: "image",
  content: "none",
  attributes: {
    src: { type: "image", required: true },
    alt: { type: "string" },
    ratio: { type: "ratio" },
    caption: { type: "string" },
    zoom: { type: "boolean" },
  },
});
