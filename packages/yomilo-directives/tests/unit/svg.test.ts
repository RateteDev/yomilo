import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { svg } from "@yomilo/directives/svg";
import { preparedData } from "../utils/prepare.ts";

test("listing the svg directive alone rejects an SVG that carries a script", () => {
  const yomilo = createYomilo({ directives: [svg], rules: [] });
  const result = yomilo.check(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>\n:::\n',
  );
  expect(result.segments[0]?.type).toBe("rejected");
  expect(result.problems.map((problem) => problem.plugin)).toEqual(["svg"]);
});

test("a fixed size, class and style are removed only by unsafe fixes and the size becomes the viewBox", () => {
  const yomilo = createYomilo({ directives: [svg], rules: [] });
  const source =
    ':::svg{alt="図"}\n<svg width="100" height="50"><rect width="10" height="10" class="x" style="fill:red"/></svg>\n:::\n';
  expect([
    yomilo.check(source, { fix: "safe" }).source,
    yomilo.check(source, { fix: "unsafe" }).source,
  ]).toEqual([
    source,
    ':::svg{alt="図"}\n<svg viewBox="0 0 100 50"><rect width="10" height="10"/></svg>\n:::\n',
  ]);
});

test("an animation of a colour is reported without a fix", () => {
  const yomilo = createYomilo({ directives: [svg], rules: [] });
  const source =
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><rect><animate attributeName="fill" values="red;blue"/></rect></svg>\n:::\n';
  const result = yomilo.check(source, { fix: "unsafe" });
  expect([result.source, result.problems.map((problem) => problem.message)]).toEqual([
    source,
    ["SVG: SVG may animate only geometry, opacity, or transform"],
  ]);
});

test("the svg plugin renames ids with the directive id and rewrites the references to them", async () => {
  const data = (await preparedData(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>\n:::\n',
  )) as { source: string };
  expect(data.source).toContain('<linearGradient id="yomilo-svg-001-id-001">');
  expect(data.source).toContain('fill="url(#yomilo-svg-001-id-001)"');
});
