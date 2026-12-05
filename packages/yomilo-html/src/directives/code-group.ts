import { codeBlock, type DirectiveHtml, element } from "../render-parts.js";

export const codeGroupHtml: DirectiveHtml = (directive) => {
  const content = directive.content;
  if (content.type !== "code-entries") {
    throw new Error(`Directive "${directive.name}" does not hold code entries`);
  }
  return [
    element(
      "div",
      { className: ["code-group"] },
      content.entries.map((entry) => codeBlock(entry.code, entry.label)),
    ),
  ];
};
