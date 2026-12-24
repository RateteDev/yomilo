import { buildCallout } from "../article-blocks.ts";
import { type DirectiveHtml, stringAttribute } from "../render-parts.ts";

const TYPES = new Set(["note", "warning", "caution"]);

export const calloutHtml: DirectiveHtml = (directive, context) => {
  const type = stringAttribute(directive, "type") ?? "note";
  if (!TYPES.has(type)) throw new Error(`Callout type "${type}" is not note, warning, or caution`);
  const label = stringAttribute(directive, "label") ?? type.toUpperCase();
  return [buildCallout({ type, labelText: label }, context.children)];
};
