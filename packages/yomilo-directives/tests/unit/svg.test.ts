import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { svg } from "@yomilo/directives/svg";
import * as engine from "@yomilo/wasm";

test("listing the svg directive alone rejects an SVG that carries a script", () => {
  const yomilo = createYomilo({ engine, directives: [svg], rules: [] });
  const result = yomilo.check(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>\n:::\n',
  );
  expect(result.segments[0]?.content.kind).toBe("rejected");
  expect(result.problems.map((problem) => problem.plugin)).toEqual(["svg"]);
});
