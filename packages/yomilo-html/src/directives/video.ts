import type { VideoData } from "@yomilo/directives/video";
import { buildVideo } from "../media.js";
import {
  booleanAttribute,
  type DirectiveHtml,
  dataOf,
  mediaSource,
  ratioAttribute,
  stringAttribute,
} from "../render-parts.js";

export const videoHtml: DirectiveHtml = (directive) => {
  const caption = stringAttribute(directive, "caption");
  return [
    buildVideo({
      src: mediaSource(dataOf<VideoData>(directive).delivery),
      alt: null,
      ratio: ratioAttribute(directive, "ratio"),
      caption: caption === null ? null : caption,
      zoom: false,
      loop: booleanAttribute(directive, "loop"),
    }),
  ];
};
