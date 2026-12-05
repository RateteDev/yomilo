import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SaxesParser } from "saxes";
import type { SvgCheck, ValidatedSvg } from "../../../src/svg/index.ts";
import { checkSvg, namespaceSvg } from "../../../src/svg/index.ts";

interface Parsed {
  readonly name: string;
  readonly attributes: Record<string, string>;
  text: string;
}

const article = readFileSync(
  new URL("../../fixtures/svg/display-catalog.svg", import.meta.url),
  "utf8",
);

function accepted(text: string): ValidatedSvg {
  const result = checkSvg(text);
  if (result.type !== "valid") {
    throw new Error(
      `Expected safe SVG to be accepted.\n${text}\n${JSON.stringify(result.problems)}`,
    );
  }
  return result.svg;
}

function rejected(text: string): Extract<SvgCheck, { type: "invalid" }>["problems"] {
  const result = checkSvg(text);
  if (result.type !== "invalid") throw new Error(`Expected unsafe SVG to be rejected.\n${text}`);
  return result.problems;
}

function validatedTwice(text: string): ValidatedSvg {
  const before = accepted(text);
  expect(accepted(before.source)).toEqual(before);
  return before;
}

function elements(svg: ValidatedSvg): Parsed[] {
  const parser = new SaxesParser({ xmlns: false });
  const found: Parsed[] = [];
  const open: Parsed[] = [];
  parser.on("opentag", (tag) => {
    const entry: Parsed = {
      name: tag.name,
      attributes: { ...(tag.attributes as Record<string, string>) },
      text: "",
    };
    found.push(entry);
    open.push(entry);
  });
  parser.on("closetag", () => {
    open.pop();
  });
  parser.on("text", (text) => {
    const current = open[open.length - 1];
    if (current !== undefined) current.text += text;
  });
  parser.on("cdata", (text) => {
    const current = open[open.length - 1];
    if (current !== undefined) current.text += text;
  });
  parser.write(svg.source).close();
  return found;
}

function named(svg: ValidatedSvg, name: string): Parsed[] {
  return elements(svg).filter((entry) => entry.name === name);
}

function targetOf(svg: ValidatedSvg, value: string | undefined, expected: string): void {
  const match = /^url\(#(.+)\)$/.exec(value ?? "");
  const id = match?.[1];
  if (id === undefined) throw new Error(`Expected a local url(#id) reference, got: ${value}`);
  const target = elements(svg).find((entry) => entry.attributes.id === id);
  expect(target?.name).toBe(expected);
}

describe("accepted SVG", () => {
  test("the real article SVG keeps its SMIL structure, labels, colors and motion paths", () => {
    const svg = validatedTwice(article);
    const counts = Object.fromEntries(
      ["defs", "marker", "path", "rect", "text", "circle", "animate", "animateMotion", "mpath"].map(
        (name) => [name, named(svg, name).length],
      ),
    );
    expect(counts).toEqual({
      defs: 1,
      marker: 1,
      path: 4,
      rect: 6,
      text: 4,
      circle: 3,
      animate: 5,
      animateMotion: 3,
      mpath: 3,
    });
    expect(named(svg, "text").map((entry) => entry.text)).toEqual([
      "記事のMDX",
      "共有の描画",
      "Web",
      "CLI",
    ]);
    const colors = new Set(
      elements(svg)
        .flatMap((entry) => [entry.attributes.fill, entry.attributes.stroke])
        .filter((value) => value?.startsWith("var(")),
    );
    expect(colors).toEqual(
      new Set(["var(--ink-sub)", "var(--surface-subtle)", "var(--border)", "var(--accent)"]),
    );
    const paths = named(svg, "mpath").map((entry) => {
      const id = entry.attributes.href?.slice(1);
      const path = elements(svg).find((candidate) => candidate.attributes.id === id);
      expect(path?.name).toBe("path");
      targetOf(svg, path?.attributes["marker-end"], "marker");
      return path?.attributes.d;
    });
    expect(paths).toEqual([
      "M128 148H172",
      "M304 148C328 148 324 68 348 68",
      "M304 148C328 148 324 228 348 228",
    ]);
    expect(named(svg, "animate").map((entry) => entry.attributes.values)).toEqual([
      "0;0;1;0",
      "0;0;1;0",
      "1;1;0;0",
      "0;0;1;1;0;0",
      "0;0;1;1;0;0",
    ]);
    expect(svg.elementNames).toEqual([
      "animate",
      "animateMotion",
      "circle",
      "defs",
      "marker",
      "mpath",
      "path",
      "rect",
      "svg",
      "text",
    ]);
    expect(svg.attributeNames).toContain("transform");
    expect(svg.attributeNames).toContain("href");
  });

  test("paint and effect categories are retained with their local targets", () => {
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
<text x="2" y="20" fill="currentColor">安全な文字</text>
</svg>`);
    for (const tag of [
      "linearGradient",
      "radialGradient",
      "marker",
      "clipPath",
      "filter",
      "feGaussianBlur",
    ]) {
      expect(named(svg, tag)).toHaveLength(1);
    }
    const painted = named(svg, "rect").find((entry) => entry.attributes.width === "100");
    targetOf(svg, painted?.attributes.fill, "linearGradient");
    targetOf(svg, painted?.attributes["clip-path"], "clipPath");
    targetOf(svg, painted?.attributes.filter, "filter");
    targetOf(svg, named(svg, "circle")[0]?.attributes.fill, "radialGradient");
    expect(named(svg, "text")[0]?.text).toBe("安全な文字");
    expect(svg.attributeNames).toContain("xmlns");
  });

  test("comments are dropped from the output without activating their contents", () => {
    const svg = validatedTwice(`<svg viewBox="0 0 20 10">
<!-- source example: <script>alert(1)</script> https://example.com/ -->
<text x="1" y="8" fill="currentColor">コメントを含む図</text>
</svg>`);
    expect(svg.source).not.toContain("script");
    expect(svg.source).not.toContain("<!--");
    expect(named(svg, "script")).toHaveLength(0);
    expect(named(svg, "text")[0]?.text).toBe("コメントを含む図");
  });

  test("CDATA becomes escaped character data and never markup", () => {
    const svg = validatedTwice(
      `<svg viewBox="0 0 20 10"><text x="1" y="8" fill="currentColor"><![CDATA[安全な <文字> & データ]]></text></svg>`,
    );
    expect(svg.source).toContain("安全な &lt;文字&gt; &amp; データ");
    expect(svg.source).not.toContain("CDATA");
    expect(named(svg, "text")[0]?.text).toBe("安全な <文字> & データ");
    expect(elements(svg).map((entry) => entry.name)).toEqual(["svg", "text"]);
  });

  test("a comment cannot assemble a CDATA terminator inside character data", () => {
    const svg = accepted(`<svg viewBox="0 0 10 10"><text>]]<!-- x -->></text></svg>`);
    expect(svg.source).toBe(`<svg viewBox="0 0 10 10"><text>]]&gt;</text></svg>`);
  });

  test("line endings are normalized and the document is trimmed", () => {
    const svg = accepted('\n\t <svg viewBox="0 0 10 10">\r\n<g/>\r<g/></svg>\r\n \t');
    expect(svg.source).toBe('<svg viewBox="0 0 10 10">\n<g/>\n<g/></svg>');
  });

  test("a prefixed SVG vocabulary is rewritten to the default namespace", () => {
    const svg = accepted(
      `<s:svg xmlns:s="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><s:defs><s:g id="a"/></s:defs><s:use x:href="#a"/></s:svg>`,
    );
    expect(svg.source).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><defs><g id="a"/></defs><use xlink:href="#a"/></svg>`,
    );
    expect(svg.elementNames).toEqual(["defs", "g", "svg", "use"]);
    expect(svg.attributeNames).toEqual(["id", "viewBox", "xlink:href", "xmlns", "xmlns:xlink"]);
  });

  test("an animated xlink:href target is rewritten to the standard prefix", () => {
    const svg = accepted(
      `<svg xmlns:x="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><g id="a"/><g id="b"/><use href="#a"><animate attributeName=" x:href " values="#a;#b" dur="1s"/></use></svg>`,
    );
    expect(svg.source).toContain('attributeName="xlink:href"');
    expect(svg.source).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
    expect(svg.attributeNames).toEqual([
      "attributeName",
      "dur",
      "href",
      "id",
      "values",
      "viewBox",
      "xlink:href",
      "xmlns:xlink",
    ]);
  });

  test("animateMotion adds transform to the vocabulary", () => {
    const svg = accepted(
      `<svg viewBox="0 0 10 10"><rect width="1" height="1"><animateMotion path="M0 0L5 5" dur="1s"/></rect></svg>`,
    );
    expect(svg.attributeNames).toEqual(["dur", "height", "path", "transform", "viewBox", "width"]);
  });

  test("a document of exactly the node limit is accepted and the next node is refused", () => {
    expect(checkSvg(`<svg>${"<g/>".repeat(9998)}</svg>`).type).toBe("valid");
    const [problem] = rejected(`<svg>${"<g/>".repeat(9999)}</svg>`);
    expect(problem).toEqual({
      message: "Invalid SVG XML: nodes limit reached",
      line: 1,
      column: 1,
    });
  });

  test("deep nesting is checked without exhausting the stack", () => {
    expect(checkSvg(`<svg>${"<g>".repeat(5000)}${"</g>".repeat(5000)}</svg>`).type).toBe("valid");
  });
});

describe("rejected SVG", () => {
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
    ["undeclared entity", `<svg viewBox="0 0 10 10"><text>&xxe;</text></svg>`],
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
    ["script in a foreign namespace", `<svg viewBox="0 0 10 10"><x:rect xmlns:x="urn:x"/></svg>`],
    ["second root element", `<svg viewBox="0 0 10 10"/><script>alert(1)</script>`],
    ["non-SVG root", `<html><body/></html>`],
    ["tag name starting with a colon", `<svg><defs></:defs></svg>`],
    ["empty input", ""],
  ];

  for (const [category, text] of unsafe) {
    test(category, () => {
      expect(rejected(text).length).toBeGreaterThan(0);
    });
  }

  test("a script element reports the SVG message at its line and column", () => {
    expect(rejected('<svg viewBox="0 0 10 10">\n<script>alert(1)</script>\n</svg>')).toEqual([
      {
        message:
          'SVG element "script" without a namespace is not allowed. Allowed examples: svg, g, defs, symbol, use, switch, a, view, rect, circle, ellipse, line, polyline, polygon, path, text',
        line: 2,
        column: 1,
      },
    ]);
  });

  test("an event attribute is located by line and character column", () => {
    const problems = rejected(
      '<svg viewBox="0 0 10 10">\n<text>図</text><rect onclick="alert(1)"/>\n</svg>',
    );
    expect(problems.map((problem) => [problem.line, problem.column])).toEqual([[2, 21]]);
    expect(problems[0]?.message).toBe(
      'SVG element "rect", attribute "onclick", value "alert(1)": attribute is not in the element allowlist. Allowed examples: id, fill, stroke, opacity, transform, font-size; geometry and filter attributes are element-specific',
    );
  });

  test("columns count characters outside the basic plane once and rows split on CR LF and CR", () => {
    const problems = rejected('<svg>\r\n😀😀😀<rect onclick="x"/>\r<script/></svg>');
    expect(problems.map((problem) => [problem.line, problem.column])).toEqual([
      [2, 10],
      [3, 1],
    ]);
  });

  test("problems are listed in source order", () => {
    const problems = rejected(
      '<svg><rect onclick="a" width="x"/><rect onclick="a" width="x"/><g id="a"/><g id="a"/></svg>',
    );
    expect(problems.map((problem) => [problem.line, problem.column])).toEqual([
      [1, 12],
      [1, 24],
      [1, 41],
      [1, 53],
      [1, 78],
    ]);
  });

  test("a duplicate id is reported on the second element only", () => {
    expect(rejected('<svg><g id="a"/><g id="a"/></svg>')).toEqual([
      {
        message: 'Duplicate id="a" on element "g"; IDs must be unique within one SVG',
        line: 1,
        column: 20,
      },
    ]);
  });

  test("XML errors are reported once at the start with the parser position in the message", () => {
    expect(rejected('<svg viewBox="0 0 10 10"><g></svg>')).toEqual([
      { message: "Invalid SVG XML: expected 'g' tag, not 'svg' at 1:29", line: 1, column: 1 },
    ]);
    expect(rejected("<svg><text>&nbsp;</text></svg>")).toEqual([
      { message: "Invalid SVG XML: unknown entity reference 'nbsp' at 1:12", line: 1, column: 1 },
    ]);
    expect(rejected("<svg><use xlink:href='#a'/></svg>")).toEqual([
      {
        message: "Invalid SVG XML: an unknown namespace prefix 'xlink' at 1:11",
        line: 1,
        column: 1,
      },
    ]);
    expect(rejected("<svg a=1/>")).toEqual([
      { message: "Invalid SVG XML: expected a quote not '1' at 1:8", line: 1, column: 1 },
    ]);
    expect(rejected("")).toEqual([
      { message: "Invalid SVG XML: the document does not have a root node", line: 1, column: 1 },
    ]);
  });

  test("a prolog is refused before the document is parsed", () => {
    expect(rejected("\n<!DOCTYPE svg><svg/>")).toEqual([
      { message: "DTD and processing instructions are not allowed", line: 2, column: 1 },
    ]);
    expect(rejected("<!-- c --><?pi?><svg/>")).toEqual([
      { message: "DTD and processing instructions are not allowed", line: 1, column: 11 },
    ]);
  });

  test("the root element must be svg", () => {
    expect(rejected("<g/>")).toEqual([
      { message: 'SVG root element "g" is not allowed; expected svg', line: 1, column: 1 },
    ]);
  });

  test("an element inside a rejected element is not reported again", () => {
    expect(rejected('<svg><script><rect onclick="x"/></script></svg>')).toHaveLength(1);
  });

  test("a reference that does not resolve is named", () => {
    const [problem] = rejected('<svg><use href="#missing"/></svg>');
    expect(problem?.message).toContain("reference #missing is undefined in this SVG");
  });

  test("animation elements must keep their required attributes", () => {
    const messages = rejected(
      '<svg><rect width="1" height="1"><animateTransform values="0;1" dur="1s"/></rect></svg>',
    ).map((problem) => problem.message);
    expect(messages).toEqual([
      'Element "animateTransform" requires attribute "attributeName"; safe animation targets include opacity, x, y, fill, and transform',
      'Element "animateTransform" requires attribute "type"; safe animation targets include opacity, x, y, fill, and transform',
    ]);
  });

  test("a syncbase reference must identify an animation element", () => {
    const messages = rejected(
      '<svg><rect id="r" width="1" height="1"><animate attributeName="x" values="1;2" dur="1s" begin="r.end"/></rect></svg>',
    ).map((problem) => problem.message);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("syncbase reference must identify an animation element");
  });

  test("mpath and textPath must reference a path", () => {
    const messages = rejected(
      '<svg><g id="p"/><rect width="1" height="1"><animateMotion dur="1s"><mpath href="#p"/></animateMotion></rect></svg>',
    ).map((problem) => problem.message);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("reference must identify a path element");
  });

  test("animateMotion without a drawing parent is refused", () => {
    const [problem] = rejected(
      '<svg><rect width="1" height="1"><animate attributeName="x" values="1;2" dur="1s"><animateMotion path="M0 0" dur="1s"/></animate></rect></svg>',
    );
    expect(problem?.message).toBe(
      "animateMotion cannot modify its animation parent; target must be a drawing element",
    );
  });
});

describe("namespaceSvg", () => {
  const body = `<svg viewBox="0 0 10 10">
<defs>
  <marker id="section-01" markerWidth="3" markerHeight="3" refX="1" refY="1" orient="auto"><path d="M0 0L2 1L0 2z" fill="currentColor"/></marker>
  <path id="shape" d="M1 1L9 9"/>
</defs>
<path d="M0 5L10 5" stroke="currentColor" marker-end="url(#section-01)"/>
<use href="#shape" fill="currentColor"/>
</svg>`;

  test("author ids survive validation and are scoped per prefix", () => {
    const svg = validatedTwice(body);
    expect(
      elements(svg)
        .map((entry) => entry.attributes.id)
        .filter((id) => id !== undefined),
    ).toEqual(["section-01", "shape"]);
    const seen = new Set(["section-01"]);
    for (const prefix of ["yomilo-svg-001", "yomilo-svg-002"]) {
      const scoped = namespaceSvg(svg, prefix);
      const ids = elements(scoped)
        .map((entry) => entry.attributes.id)
        .filter((id) => id !== undefined);
      expect(ids).toEqual([`${prefix}-id-001`, `${prefix}-id-002`]);
      for (const id of ids) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
      const motif = elements(scoped).find((entry) => entry.attributes.d === "M0 5L10 5");
      expect(motif?.attributes["marker-end"]).toBe(`url(#${prefix}-id-001)`);
      expect(named(scoped, "use")[0]?.attributes.href).toBe(`#${prefix}-id-002`);
      expect(scoped.elementNames).toEqual(svg.elementNames);
      expect(scoped.attributeNames).toEqual(svg.attributeNames);
    }
    expect(seen.size).toBe(5);
  });

  test("every reference form follows its renamed id", () => {
    const svg = accepted(
      '<svg><defs><linearGradient id="g1"/><clipPath id="c1"/><path id="p1" d="M0 0L5 5"/></defs><rect fill="url(&quot;#g1&quot;)" clip-path="url(#c1)" width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s" begin="0s; a2.end+1s; click"/></rect><circle id="c2" r="1"><animate id="a2" attributeName="fill" values="url(#g1);red" dur="1s" begin="a1.begin"/><animateMotion dur="1s"><mpath href="#p1"/></animateMotion></circle><use href="#p1" aria-labelledby="g1 c1"/></svg>',
    );
    expect(namespaceSvg(svg, "p").source).toBe(
      '<svg><defs><linearGradient id="p-id-001"/><clipPath id="p-id-002"/><path id="p-id-003" d="M0 0L5 5"/></defs><rect fill="url(#p-id-001)" clip-path="url(#p-id-002)" width="1" height="1"><animate id="p-id-004" attributeName="x" values="1;2" dur="1s" begin="0s;p-id-006.end+1s;click"/></rect><circle id="p-id-005" r="1"><animate id="p-id-006" attributeName="fill" values="url(#p-id-001);red" dur="1s" begin="p-id-004.begin"/><animateMotion dur="1s"><mpath href="#p-id-003"/></animateMotion></circle><use href="#p-id-003" aria-labelledby="p-id-001 p-id-002"/></svg>',
    );
  });

  test("a document without ids is returned unchanged", () => {
    const svg = accepted('<svg viewBox="0 0 10 10"><rect width="1" height="1"/></svg>');
    expect(namespaceSvg(svg, "p")).toEqual(svg);
  });

  test("a prefix that cannot start an SVG id is refused", () => {
    const svg = accepted(
      `<svg viewBox="0 0 10 10"><rect id="shape" width="10" height="10"/></svg>`,
    );
    for (const prefix of ["1 bad)", "", "a b", "-a", "é"]) {
      expect(() => namespaceSvg(svg, prefix)).toThrow(
        `SVG ID prefix ${JSON.stringify(prefix)} must start with an ASCII letter and contain only ASCII letters, digits, hyphens and underscores`,
      );
    }
  });
});

describe("integer attributes", () => {
  const turbulence = (octaves: string) =>
    checkSvg(`<svg><filter id="f"><feTurbulence numOctaves="${octaves}"/></filter></svg>`).type;
  const tabindex = (value: string) => checkSvg(`<svg tabindex="${value}"/>`).type;

  test("a positive integer above the old 32-bit limit is accepted while unsafe integers are not", () => {
    expect(turbulence("4294967296")).toBe("valid");
    expect(turbulence("9007199254740991")).toBe("valid");
    expect(turbulence("9007199254740992")).toBe("invalid");
    expect(turbulence("0")).toBe("invalid");
  });

  test("a signed integer must be safe", () => {
    expect(tabindex("-9007199254740991")).toBe("valid");
    expect(tabindex("-9007199254740992")).toBe("invalid");
    expect(tabindex("9007199254740992")).toBe("invalid");
  });

  test("a repeat count in a timing reference must be a safe integer", () => {
    const begin = (count: string) =>
      checkSvg(
        `<svg><rect width="1" height="1"><animate id="a" attributeName="x" values="1;2" dur="1s"/><animate attributeName="y" values="1;2" dur="1s" begin="a.repeat(${count})"/></rect></svg>`,
      ).type;
    expect(begin("4294967296")).toBe("valid");
    expect(begin("9007199254740992")).toBe("invalid");
  });
});
