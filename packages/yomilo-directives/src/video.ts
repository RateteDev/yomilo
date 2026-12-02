import { defineDirective } from "@yomilo/core";

export const video = defineDirective({
  name: "video",
  content: "none",
  attributes: {
    src: { type: "video", required: true },
    ratio: { type: "ratio" },
    caption: { type: "string" },
    loop: { type: "boolean" },
  },
});
