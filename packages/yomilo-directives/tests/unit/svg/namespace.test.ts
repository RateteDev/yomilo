import { expect, test } from "bun:test";
import { namespaceSvg } from "../../../src/svg/namespace.ts";
import { accepted } from "../../utils/svg.ts";

test("every reference form follows its renamed id", () => {
  const svg = accepted(
    '<svg><defs><linearGradient id="g1"/><clipPath id="c1"/><path id="p1" d="M0 0L5 5"/></defs><rect fill="url(&quot;#g1&quot;)" clip-path="url(#c1)" width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s" begin="0s; a2.end+1s; click"/></rect><circle id="c2" r="1"><animate id="a2" attributeName="fill" values="url(#g1);red" dur="1s" begin="a1.begin"/><animateMotion dur="1s"><mpath href="#p1"/></animateMotion></circle><use href="#p1" aria-labelledby="g1 c1"/></svg>',
  );
  expect(namespaceSvg(svg, "p").source).toBe(
    '<svg><defs><linearGradient id="p-id-001"/><clipPath id="p-id-002"/><path id="p-id-003" d="M0 0L5 5"/></defs><rect fill="url(#p-id-001)" clip-path="url(#p-id-002)" width="1" height="1"><animate id="p-id-004" attributeName="x" values="1;2" dur="1s" begin="0s;p-id-006.end+1s;click"/></rect><circle id="p-id-005" r="1"><animate id="p-id-006" attributeName="fill" values="url(#p-id-001);red" dur="1s" begin="p-id-004.begin"/><animateMotion dur="1s"><mpath href="#p-id-003"/></animateMotion></circle><use href="#p-id-003" aria-labelledby="p-id-001 p-id-002"/></svg>',
  );
});

test("a prefix that could break out of an id or a url() is refused", () => {
  const svg = accepted(`<svg viewBox="0 0 10 10"><rect id="shape" width="10" height="10"/></svg>`);
  for (const prefix of ['a")', "a b", "1a"]) {
    expect(() => namespaceSvg(svg, prefix)).toThrow("SVG ID prefix");
  }
});
