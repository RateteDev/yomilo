import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { svg } from "@yomilo/directives/svg";
import { svgColors } from "@yomilo/rules/svg-colors";

const yomilo = createYomilo({ directives: [svg], rules: [svgColors] });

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

test("fixed stop-color and animated paint attributes are reported", () => {
  const result = yomilo.check(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop stop-color="#fff" /></linearGradient></defs><rect width="8" height="8"><animate attributeName="fill" values="currentColor;none" dur="1s" /></rect></svg>\n:::\n',
  );
  expect(
    result.problems
      .filter((problem) => problem.plugin === "svg-colors")
      .map((problem) => problem.message),
  ).toEqual([
    "<stop> stop-color must use a theme token, currentColor, or a local paint reference",
    "<animate> must not animate fill; animate geometry or opacity instead",
  ]);
});
