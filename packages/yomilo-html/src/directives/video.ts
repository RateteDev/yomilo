import type { VideoData } from "@yomilo/directives/video";
import { buildVideo } from "../media.js";
import {
  booleanAttribute,
  type DirectiveHtml,
  dataOf,
  inlineText,
  ratioAttribute,
  resolveEngineMedia,
  stringAttribute,
} from "../render-parts.js";

export const videoHtml: DirectiveHtml = (directive) => {
  const caption = stringAttribute(directive, "caption");
  return [
    buildVideo({
      src: resolveEngineMedia(dataOf<VideoData>(directive).delivery),
      alt: null,
      ratio: ratioAttribute(directive, "ratio"),
      caption: caption === null ? null : inlineText(caption).value,
      zoom: false,
      loop: booleanAttribute(directive, "loop"),
    }),
  ];
};
