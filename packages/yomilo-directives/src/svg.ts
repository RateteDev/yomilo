import { type DirectiveContent, defineDirective, type RenderDirectiveContent } from "@yomilo/core";
import { checkSvg, namespaceSvg, type ValidatedSvg } from "./svg/index.ts";
import { presentationProblems } from "./svg/presentation.ts";

export type { SvgCheck, SvgProblem, ValidatedSvg } from "./svg/index.ts";

function text(content: DirectiveContent | RenderDirectiveContent): string {
  if (content.type !== "text") throw new Error("The svg directive holds text content");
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
  check: ({ content }, report) => {
    const body = text(content);
    const result = checkSvg(body);
    if (result.type === "invalid") {
      for (const problem of result.problems) {
        report(null, `SVG ${problem.line}:${problem.column}: ${problem.message}`);
      }
    }
    for (const problem of presentationProblems(body)) {
      report(null, `SVG: ${problem.message}`, problem.fix ?? undefined);
    }
  },
  prepare: ({ id, content }): ValidatedSvg => {
    const result = checkSvg(text(content));
    if (result.type === "invalid")
      throw new Error(`Directive ${id} holds SVG that was not checked`);
    return namespaceSvg(result.svg, `yomilo-${id}`);
  },
});
