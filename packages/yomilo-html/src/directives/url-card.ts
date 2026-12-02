import { type DirectiveHtml, requiredAttribute, resolveEngineMedia } from "../render-parts.js";
import { buildUrlCard } from "../url-card.js";

export const urlCardHtml: DirectiveHtml = (directive) => {
  const page = requiredAttribute(directive, "href", "page");
  const card = buildUrlCard(page.href, {
    title: page.title.state === "available" ? page.title.value : null,
    favicon: page.icon.state === "available" ? resolveEngineMedia(page.icon.value) : null,
  });
  card.properties.dataIconState = page.icon.state;
  return [card];
};
