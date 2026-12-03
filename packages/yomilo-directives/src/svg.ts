import { defineDirective } from "@yomilo/core";
import type { DirectiveContent, RenderDirectiveContent, ValidatedSvg } from "@yomilo/wasm";

function text(content: DirectiveContent | RenderDirectiveContent): string {
  if (content.kind !== "text") throw new Error("The svg directive holds text content");
  return content.value;
}

export const svg = defineDirective({
  name: "svg",
  content: "text",
  attributes: {
    alt: { type: "string" },
    caption: { type: "string" },
    zoom: { type: "boolean" },
  },
  check: ({ content }, report, engine) => {
    const result = engine.checkSvg(text(content));
    if (result.kind === "valid") return;
    for (const problem of result.value) {
      report(null, `SVG ${problem.line}:${problem.column}: ${problem.message}`);
    }
  },
  prepare: ({ id, content }, { engine }): ValidatedSvg => {
    const result = engine.checkSvg(text(content));
    if (result.kind === "invalid")
      throw new Error(`Directive ${id} holds SVG that was not checked`);
    return engine.namespaceSvg(result.value, `yomilo-${id}`);
  },
});
