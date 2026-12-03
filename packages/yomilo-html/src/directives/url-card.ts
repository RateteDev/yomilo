import type { PageFetch } from "@yomilo/directives/url-card";
import {
  type DirectiveHtml,
  dataOf,
  resolveEngineMedia,
  stringAttribute,
} from "../render-parts.js";
import { buildUrlCard } from "../url-card.js";

export const urlCardHtml: DirectiveHtml = (directive) => {
  const href = stringAttribute(directive, "href");
  if (href === null) throw new Error(`Directive ${directive.id} has no href`);
  const page = dataOf<PageFetch>(directive);
  const card = buildUrlCard(href, {
    title: page.title.state === "available" ? page.title.value : null,
    favicon: page.icon.state === "available" ? resolveEngineMedia(page.icon.value) : null,
  });
  card.properties.dataIconState = page.icon.state;
  return [card];
};
