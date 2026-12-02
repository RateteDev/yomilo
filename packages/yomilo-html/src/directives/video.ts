import { buildVideo } from "../media.js";
import {
  booleanAttribute,
  type DirectiveHtml,
  inlineText,
  ratioAttribute,
  requiredAttribute,
  resolveEngineMedia,
  stringAttribute,
} from "../render-parts.js";

export const videoHtml: DirectiveHtml = (directive) => {
  const caption = stringAttribute(directive, "caption");
  return [
    buildVideo({
      src: resolveEngineMedia(requiredAttribute(directive, "src", "video").delivery),
      alt: null,
      ratio: ratioAttribute(directive, "ratio"),
      caption: caption === null ? null : inlineText(caption).value,
      zoom: false,
      loop: booleanAttribute(directive, "loop"),
    }),
  ];
};
