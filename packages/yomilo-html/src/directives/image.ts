import type { ImageData } from "@yomilo/directives/image";
import { buildImage, EAGER_IMAGE_COUNT } from "../media.js";
import {
  booleanAttribute,
  type DirectiveHtml,
  dataOf,
  inlineText,
  ratioAttribute,
  resolveEngineMedia,
  stringAttribute,
} from "../render-parts.js";

export const imageHtml: DirectiveHtml = (directive, context) => {
  const caption = stringAttribute(directive, "caption");
  return [
    buildImage(
      {
        src: resolveEngineMedia(dataOf<ImageData>(directive).delivery),
        alt: stringAttribute(directive, "alt"),
        ratio: ratioAttribute(directive, "ratio"),
        caption: caption === null ? null : inlineText(caption).value,
        zoom: booleanAttribute(directive, "zoom"),
        loop: false,
      },
      { eager: context.sequence("image") < EAGER_IMAGE_COUNT },
    ),
  ];
};
