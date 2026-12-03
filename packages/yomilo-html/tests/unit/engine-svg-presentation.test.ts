import { expect, test } from "bun:test";
import { assertEngineSvgPresentation } from "../../src/engine-svg-presentation.js";

test("HTML SVG presentation refuses fixed dimensions and colour animation", () => {
  expect(() =>
    assertEngineSvgPresentation(
      '<svg viewBox="0 0 10 10"><text fill="currentColor">a *b*</text></svg>',
    ),
  ).not.toThrow();
  expect(() => assertEngineSvgPresentation('<svg viewBox="0 0 10 10" width="10"></svg>')).toThrow(
    "SvgInvalidFrame",
  );
  expect(() =>
    assertEngineSvgPresentation(
      '<svg viewBox="0 0 10 10"><rect fill="var(--ink)"><animate attributeName="fill" values="var(--ink);red" /></rect></svg>',
    ),
  ).toThrow("SvgForbiddenContent");
});
