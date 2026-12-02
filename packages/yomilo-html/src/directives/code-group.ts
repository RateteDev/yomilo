import { codeBlock, type DirectiveHtml, element, inlineText } from "../render-parts.js";

export const codeGroupHtml: DirectiveHtml = (directive) => {
  const content = directive.content;
  if (content.kind !== "code-entries") {
    throw new Error(`Directive "${directive.name}" does not hold code entries`);
  }
  return [
    element(
      "div",
      { className: ["code-group"] },
      content.value.map((entry) => codeBlock(entry.code, inlineText(entry.label).value)),
    ),
  ];
};
