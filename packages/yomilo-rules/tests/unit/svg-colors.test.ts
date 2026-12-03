import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { svg } from "@yomilo/directives/svg";
import { svgColors } from "@yomilo/rules/svg-colors";
import * as engine from "@yomilo/wasm";

const yomilo = createYomilo({ engine, directives: [svg], rules: [svgColors] });

test("a fixed paint colour in an SVG is reported at the SVG", () => {
  const result = yomilo.check(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><rect fill="#112233" /></svg>\n:::\n',
  );
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["svg-colors", 1],
  ]);
});

test("theme tokens and currentColor pass", () => {
  const result = yomilo.check(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><rect fill="var(--ink)" stroke="currentColor" /></svg>\n:::\n',
  );
  expect(result.problems).toEqual([]);
});
