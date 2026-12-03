import { blockOf, defineRule } from "@yomilo/core";
import type { Element } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";

const COLOR_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "color",
  "stop-color",
  "flood-color",
  "lighting-color",
]);
const COLOR_PROPERTIES = new Set(
  [...COLOR_ATTRIBUTES].map((name) =>
    name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
  ),
);
const THEME_COLOR =
  /^(?:var\(--[a-z0-9-]+\)|currentColor|none|transparent|inherit|url\(#[^)\s]+\))$/;
const ANIMATIONS = new Set(["animate", "set"]);

export function fixedColors(svg: string): string[] {
  const problems: string[] = [];
  const visit = (node: Element): void => {
    for (const [name, value] of Object.entries(node.properties)) {
      if (
        COLOR_PROPERTIES.has(name) &&
        (typeof value !== "string" || !THEME_COLOR.test(value.trim()))
      ) {
        problems.push(
          `<${node.tagName}> ${name} must use a theme token, currentColor, or a local paint reference`,
        );
      }
    }
    const target = node.properties.attributeName;
    if (
      ANIMATIONS.has(node.tagName) &&
      typeof target === "string" &&
      COLOR_ATTRIBUTES.has(target)
    ) {
      problems.push(
        `<${node.tagName}> must not animate ${target}; animate geometry or opacity instead`,
      );
    }
    for (const child of node.children) if (child.type === "element") visit(child);
  };
  for (const child of fromHtmlIsomorphic(svg, { fragment: true }).children) {
    if (child.type === "element") visit(child);
  }
  return problems;
}

export const svgColors = defineRule({
  name: "svg-colors",
  segment: (segment, report) => {
    const block = blockOf(segment);
    if (block?.kind !== "directive" || block.value.name !== "svg") return;
    if (block.value.content.kind !== "text") return;
    for (const problem of fixedColors(block.value.content.value)) report(problem);
  },
});
