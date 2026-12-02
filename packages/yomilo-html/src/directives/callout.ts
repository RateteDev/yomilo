import { buildCallout } from "../article-blocks.js";
import { type DirectiveHtml, inlineText, stringAttribute } from "../render-parts.js";

const TYPES = new Set(["note", "warning", "caution"]);

export const calloutHtml: DirectiveHtml = (directive, context) => {
  const type = stringAttribute(directive, "type") ?? "note";
  if (!TYPES.has(type)) throw new Error(`Callout type "${type}" is not note, warning, or caution`);
  const label = stringAttribute(directive, "label") ?? type.toUpperCase();
  return [buildCallout({ type, labelText: inlineText(label).value }, context.children)];
};
