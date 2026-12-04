import { blockOf, defineRule } from "@yomilo/core";
import { SaxesParser } from "saxes";

const COLOR_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "color",
  "stop-color",
  "flood-color",
  "lighting-color",
]);
const THEME_COLOR =
  /^(?:var\(--[a-z0-9-]+\)|currentColor|none|transparent|inherit|url\(#[^)\s]+\))$/;
const ANIMATIONS = new Set(["animate", "set"]);

export function fixedColors(svg: string): string[] {
  const problems: string[] = [];
  const parser = new SaxesParser({ xmlns: true });
  parser.on("error", () => {});
  parser.on("opentag", (tag) => {
    for (const attribute of Object.values(tag.attributes)) {
      if (COLOR_ATTRIBUTES.has(attribute.local) && !THEME_COLOR.test(attribute.value.trim())) {
        problems.push(
          `<${tag.local}> ${attribute.local} must use a theme token, currentColor, or a local paint reference`,
        );
      }
    }
    const target = tag.attributes.attributeName?.value;
    if (ANIMATIONS.has(tag.local) && target !== undefined && COLOR_ATTRIBUTES.has(target)) {
      problems.push(
        `<${tag.local}> must not animate ${target}; animate geometry or opacity instead`,
      );
    }
  });
  parser.write(svg).close();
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
