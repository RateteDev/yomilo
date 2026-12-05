import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { checkSvg } from "../../../src/svg/check.ts";
import { accepted, named, targetOf, validatedTwice } from "../../utils/svg.ts";

const article = readFileSync(
  new URL("../../fixtures/svg/display-catalog.svg", import.meta.url),
  "utf8",
);

test("a real article SVG is accepted with its labels and motion paths", () => {
  const svg = validatedTwice(article);
  expect(named(svg, "text").map((entry) => entry.text)).toEqual([
    "記事のMDX",
    "共有の描画",
    "Web",
    "CLI",
  ]);
  for (const mpath of named(svg, "mpath")) {
    expect(targetOf(svg, mpath.attributes.href)).toBe("path");
  }
});

test("gradients, markers, clip paths and filters are accepted with their local targets", () => {
  const svg = validatedTwice(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60">
<defs>
  <linearGradient id="linear"><stop offset="0%" stop-color="var(--accent)"/><stop offset="100%" stop-color="currentColor"/></linearGradient>
  <radialGradient id="radial"><stop offset="0%" stop-color="var(--accent)"/></radialGradient>
  <marker id="arrow" markerWidth="3" markerHeight="3" refX="1" refY="1" orient="auto"><path d="M0 0L2 1L0 2z" fill="currentColor"/></marker>
  <clipPath id="clip"><rect width="80" height="40"/></clipPath>
  <filter id="blur"><feGaussianBlur in="SourceGraphic" stdDeviation="1"/></filter>
</defs>
<rect width="100" height="50" fill="url(#linear)" clip-path="url(#clip)" filter="url(#blur)"/>
<circle cx="90" cy="30" r="10" fill="url(#radial)"/>
<path d="M0 55L100 55" stroke="currentColor" marker-end="url(#arrow)"/>
</svg>`);
  const [rect] = named(svg, "rect").filter((entry) => entry.attributes.width === "100");
  const [circle] = named(svg, "circle");
  const [line] = named(svg, "path").filter((entry) => entry.attributes.d === "M0 55L100 55");
  expect([
    targetOf(svg, rect?.attributes.fill),
    targetOf(svg, rect?.attributes["clip-path"]),
    targetOf(svg, rect?.attributes.filter),
    targetOf(svg, circle?.attributes.fill),
    targetOf(svg, line?.attributes["marker-end"]),
  ]).toEqual(["linearGradient", "clipPath", "filter", "radialGradient", "marker"]);
});

test("comments are dropped from the output without activating their contents", () => {
  const svg = accepted(`<svg viewBox="0 0 20 10">
<!-- source example: <script>alert(1)</script> -->
<text x="1" y="8">図</text>
</svg>`);
  expect(svg.source).not.toContain("script");
});

test("CDATA becomes escaped character data and never markup", () => {
  const svg = accepted(
    `<svg viewBox="0 0 20 10"><text x="1" y="8"><![CDATA[安全な <文字> & データ]]></text></svg>`,
  );
  expect(svg.source).toBe(
    `<svg viewBox="0 0 20 10"><text x="1" y="8">安全な &lt;文字&gt; &amp; データ</text></svg>`,
  );
});

test("a comment cannot assemble a CDATA terminator inside character data", () => {
  const svg = accepted(`<svg viewBox="0 0 10 10"><text>]]<!-- x -->></text></svg>`);
  expect(svg.source).toBe(`<svg viewBox="0 0 10 10"><text>]]&gt;</text></svg>`);
});

test("a prefixed SVG vocabulary is rewritten to the default namespace", () => {
  const svg = accepted(
    `<s:svg xmlns:s="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><s:defs><s:g id="a"/></s:defs><s:use x:href="#a"/></s:svg>`,
  );
  expect(svg.source).toBe(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><defs><g id="a"/></defs><use xlink:href="#a"/></svg>`,
  );
});

test("an animated xlink:href target is rewritten to the standard prefix", () => {
  const svg = accepted(
    `<svg xmlns:x="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><g id="a"/><g id="b"/><use href="#a"><animate attributeName=" x:href " values="#a;#b" dur="1s"/></use></svg>`,
  );
  expect(svg.source).toContain('attributeName="xlink:href"');
});

test("a document over the node limit is refused", () => {
  expect(checkSvg(`<svg>${"<g/>".repeat(9999)}</svg>`).type).toBe("invalid");
});

test("deep nesting is checked without exhausting the stack", () => {
  expect(checkSvg(`<svg>${"<g>".repeat(5000)}${"</g>".repeat(5000)}</svg>`).type).toBe("valid");
});

test("scripts, handlers, styles, outside references, prologs and malformed XML are rejected", () => {
  const unsafe: [string, string][] = [
    ["script", `<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>`],
    [
      "event attribute",
      `<svg viewBox="0 0 10 10"><rect width="10" height="10" onclick="alert(1)"/></svg>`,
    ],
    ["load handler on the root", `<svg viewBox="0 0 10 10" onload="alert(1)"/>`],
    [
      "foreignObject",
      `<svg viewBox="0 0 10 10"><foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">HTML</div></foreignObject></svg>`,
    ],
    [
      "style element",
      `<svg viewBox="0 0 10 10"><style>rect { fill: currentColor; }</style><rect width="10" height="10"/></svg>`,
    ],
    [
      "style attribute",
      `<svg viewBox="0 0 10 10"><rect width="10" height="10" style="fill:currentColor"/></svg>`,
    ],
    [
      "external URL",
      `<svg viewBox="0 0 10 10"><use href="https://example.com/shapes.svg#shape"/></svg>`,
    ],
    [
      "javascript URL",
      `<svg viewBox="0 0 10 10"><a href="javascript:alert(1)"><text>x</text></a></svg>`,
    ],
    [
      "javascript URL through a character reference",
      `<svg viewBox="0 0 10 10"><a href="&#106;avascript:alert(1)"><text>x</text></a></svg>`,
    ],
    [
      "external xlink URL",
      `<svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><use xlink:href="https://example.com/a.svg#x"/></svg>`,
    ],
    [
      "external font",
      `<svg viewBox="0 0 10 10"><defs><font-face><font-face-src><font-face-uri href="https://example.com/font.svg#font"/></font-face-src></font-face></defs></svg>`,
    ],
    [
      "data reference",
      `<svg viewBox="0 0 10 10"><image href="data:image/svg+xml;base64,PHN2Zy8+" width="10" height="10"/></svg>`,
    ],
    ["reference to an id outside the SVG", `<svg><use href="#section-01"/></svg>`],
    ["DTD", `<!DOCTYPE svg><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`],
    [
      "processing instruction",
      `<?yomilo safe?><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`,
    ],
    ["XML declaration", `<?xml version="1.0"?><svg viewBox="0 0 10 10"/>`],
    [
      "external entity",
      `<!DOCTYPE svg [<!ENTITY external SYSTEM "https://example.com/entity.svg">]><svg viewBox="0 0 10 10"><text>&external;</text></svg>`,
    ],
    ["undeclared entity", `<svg viewBox="0 0 10 10"><text>&nbsp;</text></svg>`],
    [
      "SMIL external reference",
      `<svg viewBox="0 0 10 10"><defs><path id="shape" d="M0 0L10 10"/></defs><use href="#shape"><set attributeName="href" to="https://example.com/other.svg#shape" begin="0s"/></use></svg>`,
    ],
    [
      "SMIL style mutation",
      `<svg viewBox="0 0 10 10"><rect width="10" height="10"><animate attributeName="style" values="fill:currentColor;display:none" dur="1s"/></rect></svg>`,
    ],
    [
      "SMIL retargeting another animation",
      `<svg viewBox="0 0 10 10"><rect width="1" height="1"><animate id="a" attributeName="width" values="1;2" dur="1s"/></rect><animate href="#a" attributeName="width" values="1;2" dur="1s"/></svg>`,
    ],
    [
      "namespaced script",
      `<svg viewBox="0 0 10 10"><s:script xmlns:s="http://www.w3.org/2000/svg">alert(1)</s:script></svg>`,
    ],
    ["element in a foreign namespace", `<svg viewBox="0 0 10 10"><x:rect xmlns:x="urn:x"/></svg>`],
    ["undeclared namespace prefix", `<svg><use xlink:href="#a"/><g id="a"/></svg>`],
    ["duplicate id", `<svg><g id="a"/><g id="a"/></svg>`],
    ["second root element", `<svg viewBox="0 0 10 10"/><script>alert(1)</script>`],
    ["non-SVG root", `<html><body/></html>`],
    ["unclosed element", `<svg viewBox="0 0 10 10"><g></svg>`],
    ["tag name starting with a colon", `<svg><defs></:defs></svg>`],
    ["empty input", ""],
  ];
  const passed = unsafe.filter(([, text]) => checkSvg(text).type !== "invalid");
  expect(passed.map(([category]) => category)).toEqual([]);
});
