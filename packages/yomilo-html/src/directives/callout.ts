import { buildCallout } from "../article-blocks.js";
import { type DirectiveHtml, inlineText, stringAttribute } from "../render-parts.js";

export const calloutHtml: DirectiveHtml = (directive, context) => {
  const type = stringAttribute(directive, "type") ?? "note";
  const label = stringAttribute(directive, "label") ?? type.toUpperCase();
  return [buildCallout({ type, labelText: inlineText(label).value }, context.children)];
};
