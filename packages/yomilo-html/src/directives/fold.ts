import {
  booleanAttribute,
  type DirectiveHtml,
  element,
  stringAttribute,
  text,
} from "../render-parts.js";

export const foldHtml: DirectiveHtml = (directive, context) => {
  const title = stringAttribute(directive, "title");
  if (title === null) throw new Error(`Directive ${directive.id} has no title`);
  return [
    element("details", { className: ["fold"], open: booleanAttribute(directive, "open") }, [
      element("summary", {}, [text(title)]),
      ...context.children,
    ]),
  ];
};
