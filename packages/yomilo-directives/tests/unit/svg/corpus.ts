import { readFileSync } from "node:fs";
import { kind as attributeKind } from "../../../src/svg/policy.ts";

export interface Case {
  readonly name: string;
  readonly text: string;
}

const root = new URL("../../../../../", import.meta.url);

function read(path: string): string {
  return readFileSync(new URL(path, root), "utf8");
}

function conformanceSvg(): string {
  const source = read("crates/yomilo-core/tests/fixtures/conformance.md");
  const match = /:::svg\{[^\n]*\}\n([\s\S]*?)\n:::/.exec(source);
  if (match === null || match[1] === undefined) throw new Error("conformance.md lost its SVG");
  return match[1];
}

const paintAndEffects = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60">
<defs>
  <linearGradient id="linear"><stop offset="0%" stop-color="var(--accent)"/><stop offset="100%" stop-color="currentColor"/></linearGradient>
  <radialGradient id="radial"><stop offset="0%" stop-color="var(--accent)"/><stop offset="100%" stop-color="currentColor"/></radialGradient>
  <marker id="arrow" markerWidth="3" markerHeight="3" refX="1" refY="1" orient="auto"><path d="M0 0L2 1L0 2z" fill="currentColor"/></marker>
  <clipPath id="clip"><rect width="80" height="40"/></clipPath>
  <filter id="blur"><feGaussianBlur in="SourceGraphic" stdDeviation="1"/></filter>
</defs>
<rect width="100" height="50" fill="url(#linear)" clip-path="url(#clip)" filter="url(#blur)"/>
<circle cx="90" cy="30" r="10" fill="url(#radial)"/>
<path d="M0 55L100 55" stroke="currentColor" marker-end="url(#arrow)"/>
<text x="2" y="20" fill="currentColor">安全な文字</text>
</svg>`;

const authorIds = `<svg viewBox="0 0 10 10">
<defs>
  <marker id="section-01" markerWidth="3" markerHeight="3" refX="1" refY="1" orient="auto"><path d="M0 0L2 1L0 2z" fill="currentColor"/></marker>
  <path id="shape" d="M1 1L9 9"/>
</defs>
<path d="M0 5L10 5" stroke="currentColor" marker-end="url(#section-01)"/>
<use href="#shape" fill="currentColor"/>
</svg>`;

export const rustCases: readonly Case[] = [
  {
    name: "tools: display catalog fixture",
    text: read("crates/yomilo-tools/tests/fixtures/svg/display-catalog.svg"),
  },
  { name: "tools: paint and effect categories", text: paintAndEffects },
  { name: "tools: author ids", text: authorIds },
  {
    name: "tools: comments",
    text: `<svg viewBox="0 0 20 10">
<!-- source example: <script>alert(1)</script> https://example.com/ -->
<text x="1" y="8" fill="currentColor">コメントを含む図</text>
</svg>`,
  },
  {
    name: "tools: cdata",
    text: `<svg viewBox="0 0 20 10"><text x="1" y="8" fill="currentColor"><![CDATA[安全な <文字> & データ]]></text></svg>`,
  },
  {
    name: "tools: unsafe script",
    text: `<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>`,
  },
  {
    name: "tools: unsafe event attribute",
    text: `<svg viewBox="0 0 10 10"><rect width="10" height="10" onclick="alert(1)"/></svg>`,
  },
  {
    name: "tools: unsafe foreignObject",
    text: `<svg viewBox="0 0 10 10"><foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">HTML</div></foreignObject></svg>`,
  },
  {
    name: "tools: unsafe style element",
    text: `<svg viewBox="0 0 10 10"><style>rect { fill: currentColor; }</style><rect width="10" height="10"/></svg>`,
  },
  {
    name: "tools: unsafe style attribute",
    text: `<svg viewBox="0 0 10 10"><rect width="10" height="10" style="fill:currentColor"/></svg>`,
  },
  {
    name: "tools: unsafe external URL",
    text: `<svg viewBox="0 0 10 10"><use href="https://example.com/shapes.svg#shape"/></svg>`,
  },
  {
    name: "tools: unsafe external font",
    text: `<svg viewBox="0 0 10 10"><defs><font-face><font-face-src><font-face-uri href="https://example.com/font.svg#font"/></font-face-src></font-face></defs></svg>`,
  },
  {
    name: "tools: unsafe data reference",
    text: `<svg viewBox="0 0 10 10"><image href="data:image/svg+xml;base64,PHN2Zy8+" width="10" height="10"/></svg>`,
  },
  {
    name: "tools: unsafe DTD",
    text: `<!DOCTYPE svg><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`,
  },
  {
    name: "tools: unsafe processing instruction",
    text: `<?yomilo safe?><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`,
  },
  {
    name: "tools: unsafe external entity",
    text: `<!DOCTYPE svg [<!ENTITY external SYSTEM "https://example.com/entity.svg">]><svg viewBox="0 0 10 10"><text>&external;</text></svg>`,
  },
  {
    name: "tools: unsafe SMIL external reference",
    text: `<svg viewBox="0 0 10 10"><defs><path id="shape" d="M0 0L10 10"/></defs><use href="#shape"><set attributeName="href" to="https://example.com/other.svg#shape" begin="0s"/></use></svg>`,
  },
  {
    name: "tools: unsafe SMIL style mutation",
    text: `<svg viewBox="0 0 10 10"><rect width="10" height="10"><animate attributeName="style" values="fill:currentColor;display:none" dur="1s"/></rect></svg>`,
  },
  {
    name: "tools: located problem",
    text: '<svg viewBox="0 0 10 10">\n<text>図</text><rect onclick="alert(1)"/>\n</svg>',
  },
  {
    name: "tools: namespace prefix subject",
    text: `<svg viewBox="0 0 10 10"><rect id="shape" width="10" height="10"/></svg>`,
  },
  {
    name: "tools json: multi-line script",
    text: '<svg viewBox="0 0 10 10">\n<script>alert(1)</script>\n</svg>',
  },
  {
    name: "tools json: forged source",
    text: "<svg><script>alert(1)</script></svg>",
  },
  {
    name: "tools media: delivery bytes",
    text: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`,
  },
  { name: "core conformance: svg directive", text: conformanceSvg() },
  {
    name: "core: rect with id",
    text: `<svg viewBox="0 0 10 10"><rect id="shape" width="10" height="10"/></svg>`,
  },
  { name: "core: empty svg", text: `<svg viewBox="0 0 10 10"></svg>` },
];

const SVG = "http://www.w3.org/2000/svg";
const XLINK = "http://www.w3.org/1999/xlink";

function nested(depth: number, inner = ""): string {
  return `<svg viewBox="0 0 10 10">${"<g>".repeat(depth)}${inner}${"</g>".repeat(depth)}</svg>`;
}

function wrap(body: string, attributes = ""): string {
  return `<svg viewBox="0 0 10 10"${attributes}>${body}</svg>`;
}

export const hostileCases: readonly Case[] = [
  { name: "script with cdata", text: wrap("<script><![CDATA[alert(1)]]></script>") },
  { name: "script with href", text: wrap('<script href="https://evil.example/x.js"/>') },
  {
    name: "script with xlink href",
    text: wrap(`<script xmlns:xlink="${XLINK}" xlink:href="data:text/javascript,alert(1)"/>`),
  },
  { name: "namespaced script", text: wrap(`<s:script xmlns:s="${SVG}">alert(1)</s:script>`) },
  { name: "uppercase script", text: wrap("<SCRIPT>alert(1)</SCRIPT>") },
  { name: "onload on root", text: '<svg viewBox="0 0 10 10" onload="alert(1)"/>' },
  { name: "onclick on rect", text: wrap('<rect width="1" height="1" onclick="alert(1)"/>') },
  { name: "onmouseover on g", text: wrap('<g onmouseover="alert(1)"/>') },
  {
    name: "uppercase event handler",
    text: wrap('<rect width="1" height="1" ONCLICK="alert(1)"/>'),
  },
  { name: "namespaced event handler", text: wrap('<rect xmlns:x="urn:x" x:onclick="alert(1)"/>') },
  {
    name: "javascript href on a",
    text: wrap('<a href="javascript:alert(1)"><text x="1" y="1">x</text></a>'),
  },
  {
    name: "javascript href with entity",
    text: wrap('<a href="&#106;avascript:alert(1)"><text>x</text></a>'),
  },
  {
    name: "javascript xlink href",
    text: wrap(`<a xmlns:xlink="${XLINK}" xlink:href="javascript:alert(1)"/>`),
  },
  { name: "external href on a", text: wrap('<a href="https://example.com"><text>x</text></a>') },
  { name: "external href on use", text: wrap('<use href="http://evil.example/a.svg#x"/>') },
  { name: "protocol relative href", text: wrap('<use href="//evil.example/a.svg#x"/>') },
  { name: "data href on use", text: wrap('<use href="data:image/svg+xml,%3Csvg/%3E"/>') },
  {
    name: "xlink external href",
    text: wrap(`<use xmlns:xlink="${XLINK}" xlink:href="https://evil.example/a.svg#x"/>`),
  },
  {
    name: "xlink local href",
    text: wrap(`<defs><g id="a"/></defs><use xmlns:xlink="${XLINK}" xlink:href="#a"/>`),
  },
  {
    name: "xlink local href declared on root",
    text: `<svg xmlns:xlink="${XLINK}" viewBox="0 0 10 10"><defs><g id="a"/></defs><use xlink:href="#a"/></svg>`,
  },
  {
    name: "xlink href without declaration",
    text: wrap('<defs><g id="a"/></defs><use xlink:href="#a"/>'),
  },
  {
    name: "xlink href other prefix",
    text: wrap(`<defs><g id="a"/></defs><use xmlns:x="${XLINK}" x:href="#a"/>`),
  },
  {
    name: "xlink prefix bound elsewhere",
    text: wrap('<defs><g id="a"/></defs><use xmlns:xlink="urn:evil" xlink:href="#a"/>'),
  },
  {
    name: "href and xlink href both",
    text: wrap(`<defs><g id="a"/></defs><use xmlns:xlink="${XLINK}" href="#a" xlink:href="#a"/>`),
  },
  { name: "undefined local href", text: wrap('<use href="#missing"/>') },
  { name: "empty fragment href", text: wrap('<use href="#"/>') },
  {
    name: "foreignObject html",
    text: wrap(
      '<foreignObject width="1" height="1"><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></body></foreignObject>',
    ),
  },
  {
    name: "foreignObject nested allowed",
    text: wrap(
      '<foreignObject><rect width="1" height="1"/></foreignObject><rect width="1" height="1"/>',
    ),
  },
  { name: "iframe", text: wrap("<iframe/>") },
  { name: "image element", text: wrap('<image href="x.png" width="1" height="1"/>') },
  {
    name: "style element with import",
    text: wrap("<style>@import url(https://evil.example/a.css);</style>"),
  },
  {
    name: "style attribute with url",
    text: wrap('<rect style="fill:url(https://evil.example/x)" width="1" height="1"/>'),
  },
  { name: "class attribute", text: wrap('<rect class="a b" width="1" height="1"/>') },
  { name: "class with control value", text: wrap('<rect class="a&#1;b"/>') },
  {
    name: "DOCTYPE with internal entity",
    text: '<!DOCTYPE svg [<!ENTITY a "b">]><svg viewBox="0 0 10 10"><text>&a;</text></svg>',
  },
  {
    name: "billion laughs",
    text: '<!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;&a;">]><svg viewBox="0 0 10 10"><text>&b;</text></svg>',
  },
  { name: "lowercase doctype", text: '<!doctype svg><svg viewBox="0 0 10 10"/>' },
  { name: "doctype after comment", text: '<!-- c --><!DOCTYPE svg><svg viewBox="0 0 10 10"/>' },
  { name: "doctype inside element", text: wrap("<!DOCTYPE svg>") },
  { name: "xml declaration", text: '<?xml version="1.0"?><svg viewBox="0 0 10 10"/>' },
  {
    name: "xml declaration after bom",
    text: '\ufeff<?xml version="1.0"?><svg viewBox="0 0 10 10"/>',
  },
  { name: "processing instruction after root", text: '<svg viewBox="0 0 10 10"/><?pi data?>' },
  { name: "processing instruction inside", text: wrap("<?pi data?>") },
  { name: "xml-stylesheet pi", text: '<?xml-stylesheet href="a.css"?><svg viewBox="0 0 10 10"/>' },
  { name: "processing instruction in comment", text: wrap("<!-- <?pi x?> -->") },
  { name: "processing instruction in cdata", text: wrap("<text><![CDATA[<?pi x?>]]></text>") },
  { name: "unknown entity", text: wrap("<text>&xxe;</text>") },
  { name: "nbsp entity", text: wrap("<text>&nbsp;</text>") },
  { name: "entity in attribute", text: wrap('<rect width="&xxe;"/>') },
  { name: "bare ampersand in text", text: wrap("<text>a & b</text>") },
  { name: "bare ampersand in attribute", text: wrap('<rect width="a & b"/>') },
  { name: "entity without semicolon", text: wrap("<text>&amp</text>") },
  { name: "predefined entities", text: wrap("<text>&lt;&gt;&amp;&quot;&apos;</text>") },
  { name: "numeric references", text: wrap("<text>&#65;&#x42;&#x1F600;</text>") },
  { name: "numeric reference zero", text: wrap("<text>&#0;</text>") },
  { name: "numeric reference control", text: wrap("<text>&#1;</text>") },
  { name: "numeric reference noncharacter", text: wrap("<text>&#xFFFE;</text>") },
  { name: "numeric reference empty", text: wrap("<text>&#;</text>") },
  { name: "numeric reference hex empty", text: wrap("<text>&#x;</text>") },
  { name: "numeric reference uppercase x", text: wrap("<text>&#X41;</text>") },
  { name: "numeric reference too large for char", text: wrap("<text>&#x110000;</text>") },
  { name: "numeric reference overflow", text: wrap("<text>&#99999999999;</text>") },
  { name: "numeric reference in attribute", text: wrap('<rect width="&#49;0" height="1"/>') },
  {
    name: "attribute char reference newline",
    text: wrap('<rect width="1" height="1" class="a&#10;b&#9;c"/>'),
  },
  {
    name: "attribute literal whitespace",
    text: wrap('<rect width="1" height="1" class="a\nb\tc\r\nd\re"/>'),
  },
  { name: "cdata plain", text: wrap("<text><![CDATA[a < b && c > d]]></text>") },
  { name: "cdata empty", text: wrap("<text><![CDATA[]]></text>") },
  {
    name: "cdata with angle script",
    text: wrap("<text><![CDATA[<script>alert(1)</script>]]></text>"),
  },
  { name: "cdata with split terminator", text: wrap("<text><![CDATA[a]]]]><![CDATA[>b]]></text>") },
  { name: "cdata with carriage return", text: wrap("<text><![CDATA[a\r\nb\rc]]></text>") },
  { name: "cdata unterminated", text: wrap("<text><![CDATA[a</text>") },
  { name: "cdata at top level", text: '<![CDATA[x]]><svg viewBox="0 0 10 10"/>' },
  { name: "text containing cdata terminator", text: wrap("<text>a ]]> b</text>") },
  { name: "text containing gt", text: wrap("<text>a > b</text>") },
  { name: "comment simple", text: wrap("<!-- hello -->") },
  { name: "comment with gt", text: wrap("<!-- a > b -->") },
  {
    name: "comment containing markup",
    text: wrap("<!-- <script>alert(1)</script> --><rect width='1' height='1'/>"),
  },
  { name: "comment with double dash", text: wrap("<!-- a -- b -->") },
  { name: "comment ending dash", text: wrap("<!-- a --->") },
  { name: "comment unterminated", text: wrap("<!-- a") },
  { name: "comment before root", text: '<!-- c --><svg viewBox="0 0 10 10"/>' },
  { name: "comment after root", text: '<svg viewBox="0 0 10 10"/><!-- c -->' },
  { name: "comment splitting text", text: wrap("<text>a<!-- x -->b</text>") },
  { name: "comment producing cdata end", text: wrap("<text>]]<!-- x -->></text>") },
  { name: "comment with cdata marker", text: wrap("<!-- <![CDATA[ --><text>x</text>") },
  { name: "comment inside tag", text: '<svg <!-- c --> viewBox="0 0 10 10"/>' },
  { name: "empty comment", text: wrap("<!---->") },
  { name: "style class mix", text: wrap('<g class="x" id="g1"><rect width="1" height="1"/></g>') },
  {
    name: "duplicate ids",
    text: wrap('<rect id="a" width="1" height="1"/><rect id="a" width="1" height="1"/>'),
  },
  { name: "duplicate ids three", text: wrap('<g id="a"/><g id="a"/><g id="a"/>') },
  { name: "invalid id", text: wrap('<g id="a b"/>') },
  { name: "empty id", text: wrap('<g id=""/>') },
  { name: "id with spaces around", text: wrap('<g id=" a "/>') },
  { name: "id with unicode", text: wrap('<g id="図1"/><use href="#図1"/>') },
  { name: "id with colon and dot", text: wrap('<g id="a:b.c-d_e"/><use href="#a:b.c-d_e"/>') },
  { name: "xml:id", text: wrap('<g xml:id="a"/>') },
  { name: "xml:id and id", text: wrap('<g xml:id="a" id="b"/><use href="#a"/>') },
  { name: "prefixed id", text: wrap('<g xmlns:x="urn:x" x:id="a"/><use href="#a"/>') },
  {
    name: "xml:space and xml:lang",
    text: wrap('<text xml:space="preserve" xml:lang="ja">x</text>'),
  },
  { name: "xml:base", text: wrap('<g xml:base="https://evil.example/"/>') },
  {
    name: "svg prefix on all elements",
    text: `<s:svg xmlns:s="${SVG}" viewBox="0 0 10 10"><s:rect width="1" height="1"/></s:svg>`,
  },
  {
    name: "svg prefix with xlink",
    text: `<s:svg xmlns:s="${SVG}" xmlns:x="${XLINK}" viewBox="0 0 10 10"><s:defs><s:g id="a"/></s:defs><s:use x:href="#a"/></s:svg>`,
  },
  {
    name: "svg prefix and default",
    text: `<s:svg xmlns:s="${SVG}" xmlns="urn:other" viewBox="0 0 10 10"><s:rect width="1" height="1"/></s:svg>`,
  },
  {
    name: "svg prefix with self closing root",
    text: `<s:svg xmlns:s="${SVG}" viewBox="0 0 10 10"/>`,
  },
  {
    name: "svg prefix with comments and cdata",
    text: `<s:svg xmlns:s="${SVG}"><!-- c --><s:text><![CDATA[x<y]]></s:text></s:svg>`,
  },
  {
    name: "svg prefix mixed unprefixed child",
    text: `<s:svg xmlns:s="${SVG}"><rect width="1" height="1"/></s:svg>`,
  },
  {
    name: "svg prefix on only a child",
    text: `<svg xmlns:s="${SVG}"><s:rect width="1" height="1"/></svg>`,
  },
  {
    name: "default svg namespace",
    text: `<svg xmlns="${SVG}" viewBox="0 0 10 10"><rect width="1" height="1"/></svg>`,
  },
  { name: "default namespace with spaces", text: `<svg xmlns=" ${SVG} " viewBox="0 0 10 10"/>` },
  {
    name: "foreign default namespace",
    text: '<svg xmlns="http://evil.example/" viewBox="0 0 10 10"/>',
  },
  {
    name: "foreign default namespace on child",
    text: wrap('<g xmlns="http://evil.example/"><rect/></g>'),
  },
  { name: "empty default namespace", text: '<svg xmlns="" viewBox="0 0 10 10"/>' },
  {
    name: "empty default namespace on child",
    text: `<svg xmlns="${SVG}"><g xmlns=""><rect width="1" height="1"/></g></svg>`,
  },
  { name: "xhtml namespace child", text: wrap('<div xmlns="http://www.w3.org/1999/xhtml"/>') },
  { name: "unknown element prefix", text: wrap("<x:rect/>") },
  { name: "unknown attribute prefix", text: wrap('<rect x:a="1"/>') },
  { name: "xmlns prefix on element", text: wrap("<xmlns:g/>") },
  {
    name: "xmlns redeclared xml",
    text: wrap('<g xmlns:xml="http://www.w3.org/XML/1998/namespace"/>'),
  },
  { name: "xmlns xml wrong uri", text: wrap('<g xmlns:xml="urn:x"/>') },
  {
    name: "xml uri on other prefix",
    text: wrap('<g xmlns:a="http://www.w3.org/XML/1998/namespace"/>'),
  },
  { name: "xmlns uri declared", text: wrap('<g xmlns:a="http://www.w3.org/2000/xmlns/"/>') },
  { name: "xmlns uri as default", text: wrap('<g xmlns="http://www.w3.org/2000/xmlns/"/>') },
  { name: "xml uri as default", text: wrap('<g xmlns="http://www.w3.org/XML/1998/namespace"/>') },
  { name: "duplicate namespace declaration", text: wrap('<g xmlns:a="urn:a" xmlns:a="urn:b"/>') },
  {
    name: "unused namespace declarations",
    text: wrap('<g xmlns:a="urn:a" xmlns:b="urn:b"><rect width="1" height="1"/></g>'),
  },
  {
    name: "unused xlink declaration on root",
    text: `<svg xmlns:xlink="${XLINK}" viewBox="0 0 10 10"/>`,
  },
  {
    name: "wrong xlink declaration on root",
    text: '<svg xmlns:xlink="urn:wrong" viewBox="0 0 10 10"/>',
  },
  {
    name: "duplicate expanded attribute",
    text: wrap('<g xmlns:a="urn:x" xmlns:b="urn:x" a:k="1" b:k="2"/>'),
  },
  { name: "duplicate attribute", text: wrap('<rect width="1" width="2"/>') },
  { name: "attribute without value", text: wrap("<rect width/>") },
  { name: "unquoted attribute", text: wrap("<rect width=1/>") },
  { name: "attribute with lt", text: wrap('<rect width="<"/>') },
  { name: "attribute with gt", text: wrap('<rect class=">"/>') },
  { name: "single quoted attributes", text: wrap("<rect width='1' height='1' class='a\"b'/>") },
  { name: "attribute spacing around equals", text: wrap('<rect width = "1" height\n=\n"1"/>') },
  { name: "attribute no space between", text: wrap('<rect width="1"height="1"/>') },
  {
    name: "tab and newline in tag",
    text: '<svg\tviewBox="0 0 10 10"\n\n>\n<rect\twidth="1"\r\nheight="1"/></svg>',
  },
  { name: "closing tag with space", text: '<svg viewBox="0 0 10 10"></svg  >' },
  { name: "mismatched close", text: '<svg viewBox="0 0 10 10"><g></svg>' },
  { name: "mismatched close prefix", text: `<s:svg xmlns:s="${SVG}"></svg>` },
  { name: "unclosed root", text: '<svg viewBox="0 0 10 10">' },
  { name: "unclosed child", text: '<svg viewBox="0 0 10 10"><g>' },
  { name: "open tag only", text: "<svg" },
  { name: "open tag attribute only", text: "<svg a" },
  { name: "open tag attribute value unfinished", text: '<svg a="1' },
  { name: "open tag after attribute", text: '<svg a="1" ' },
  { name: "slash without gt", text: "<svg/" },
  { name: "slash then letter", text: "<svg/x>" },
  { name: "empty input", text: "" },
  { name: "whitespace only", text: " \n\t " },
  { name: "text only", text: "hello" },
  { name: "comment only", text: "<!-- a -->" },
  { name: "text before root", text: 'x <svg viewBox="0 0 10 10"/>' },
  { name: "text after root", text: '<svg viewBox="0 0 10 10"/> x' },
  { name: "two roots", text: '<svg viewBox="0 0 10 10"/><svg viewBox="0 0 10 10"/>' },
  { name: "two roots with script", text: '<svg viewBox="0 0 10 10"/><script>alert(1)</script>' },
  { name: "close tag first", text: "</svg>" },
  { name: "non svg root", text: "<html><body/></html>" },
  { name: "uppercase svg root", text: "<SVG/>" },
  { name: "svg root with foreign namespace", text: '<svg xmlns="urn:x"/>' },
  { name: "name only lt", text: "<" },
  { name: "lt space", text: "< svg/>" },
  { name: "lt digit", text: "<1svg/>" },
  { name: "colon element", text: "<:svg/>" },
  { name: "double colon element", text: wrap("<a:b:c/>") },
  { name: "trailing colon element", text: wrap("<a:/>") },
  { name: "colon attribute", text: wrap('<rect :width="1"/>') },
  { name: "bom prefix", text: '\ufeff<svg viewBox="0 0 10 10"/>' },
  { name: "bom in middle", text: '<svg viewBox="0 0 10 10">\ufeff</svg>' },
  { name: "leading and trailing whitespace", text: '  \n\t<svg viewBox="0 0 10 10"/>\n \t ' },
  { name: "leading vertical tab", text: '\u000b<svg viewBox="0 0 10 10"/>' },
  { name: "control character in text", text: wrap("<text>\u0001</text>") },
  { name: "control character in attribute", text: wrap('<rect class="\u0001"/>') },
  { name: "noncharacter in text", text: wrap("<text>\uFFFE</text>") },
  { name: "noncharacter ffff in attribute", text: wrap('<rect class="\uFFFF"/>') },
  { name: "control character in comment", text: wrap("<!-- \u0002 -->") },
  { name: "control character in cdata", text: wrap("<text><![CDATA[\u0003]]></text>") },
  { name: "control character in name", text: wrap("<a\u0001b/>") },
  { name: "nel in attribute value", text: wrap('<rect class="a\u0085b"/>') },
  { name: "astral text", text: wrap("<text>😀</text>") },
  {
    name: "astral before error on same line",
    text: '<svg viewBox="0 0 10 10"><text>😀😀</text><rect onclick="x"/></svg>',
  },
  { name: "astral in attribute value error", text: wrap('<rect class="😀" onclick="😀"/>') },
  { name: "astral element name", text: wrap("<😀/>") },
  { name: "astral attribute name", text: wrap('<rect 😀="1"/>') },
  { name: "combining mark in value", text: wrap('<rect class="e\u0301" onclick="e\u0301"/>') },
  { name: "unicode names", text: wrap('<g id="é"/><use href="#é"/>') },
  { name: "unicode attribute name", text: wrap('<rect é="1"/>') },
  { name: "unicode element name", text: wrap("<é/>") },
  { name: "middle dot in name", text: wrap("<a\u00b7b/>") },
  { name: "name with digit start after prefix", text: wrap("<a:1b/>") },
  {
    name: "crlf line endings",
    text: '<svg viewBox="0 0 10 10">\r\n<rect width="1" height="1"/>\r\n<script/>\r\n</svg>',
  },
  {
    name: "lone cr line endings",
    text: '<svg viewBox="0 0 10 10">\r<rect width="1" height="1"/>\r<script/>\r</svg>',
  },
  { name: "mixed line endings", text: '<svg viewBox="0 0 10 10">\r\n\n\r<script/>\n\r</svg>' },
  {
    name: "crlf inside comment and cdata",
    text: wrap("<!--\r\n-->\r\n<text><![CDATA[a\r\nb]]></text>"),
  },
  {
    name: "problem on later line after astral",
    text: '<svg viewBox="0 0 10 10">\n😀😀😀<rect onclick="x"/></svg>',
  },
  {
    name: "multiple problems out of order",
    text: wrap('<rect onclick="a" width="x"/><script/><g id="a"/><g id="a"/>'),
  },
  {
    name: "problem inside blocked element is skipped",
    text: wrap('<script><rect onclick="x"/></script><rect onclick="y"/>'),
  },
  {
    name: "nested blocked elements",
    text: wrap("<foreignObject><script/></foreignObject><style/>"),
  },
  { name: "repeated identical problems", text: wrap('<rect onclick="x"/><rect onclick="x"/>') },
  {
    name: "animate opacity",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="opacity" values="0;1" dur="1s" repeatCount="indefinite"/></rect>',
    ),
  },
  {
    name: "animate without attributeName",
    text: wrap('<rect width="1" height="1"><animate values="0;1" dur="1s"/></rect>'),
  },
  {
    name: "animate unsafe attributeName",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="onclick" values="a;b" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate attributeName href external",
    text: wrap(
      '<a href="#a"><animate attributeName="href" values="https://evil.example/;#a" dur="1s"/></a><g id="a"/>',
    ),
  },
  {
    name: "animate attributeName xlink href",
    text: wrap(
      `<a xmlns:xlink="${XLINK}" xlink:href="#a"><animate attributeName="xlink:href" values="#a;#b" dur="1s"/></a><g id="a"/><g id="b"/>`,
    ),
  },
  {
    name: "animate attributeName xlink href unbound",
    text: wrap(
      '<a href="#a"><animate attributeName="xlink:href" values="#a;#b" dur="1s"/></a><g id="a"/><g id="b"/>',
    ),
  },
  {
    name: "animate attributeName xlink href wrong ns",
    text: wrap(
      '<a xmlns:xlink="urn:wrong" href="#a"><animate attributeName="xlink:href" values="#a" dur="1s"/></a><g id="a"/>',
    ),
  },
  {
    name: "animate attributeName other prefix for xlink",
    text: wrap(
      `<a xmlns:x="${XLINK}" href="#a"><animate attributeName=" x:href " values="#a;#b" dur="1s"/></a><g id="a"/><g id="b"/>`,
    ),
  },
  {
    name: "set href to external",
    text: wrap('<a href="#a"><set attributeName="href" to="javascript:alert(1)"/></a><g id="a"/>'),
  },
  {
    name: "set href local",
    text: wrap('<a href="#a"><set attributeName="href" to="#b"/></a><g id="a"/><g id="b"/>'),
  },
  {
    name: "set unknown target",
    text: wrap(
      '<rect width="1" height="1"><set attributeName="width" to="2" begin="x.end"/></rect>',
    ),
  },
  {
    name: "animate with href target",
    text: wrap(
      '<rect id="r" width="1" height="1"/><animate href="#r" attributeName="width" values="1;2" dur="1s"/>',
    ),
  },
  {
    name: "animate with href to missing",
    text: wrap('<animate href="#nope" attributeName="width" values="1;2" dur="1s"/>'),
  },
  {
    name: "animate with href to animation",
    text: wrap(
      '<rect width="1" height="1"><animate id="a1" attributeName="width" values="1;2" dur="1s"/></rect><animate href="#a1" attributeName="width" values="1;2" dur="1s"/>',
    ),
  },
  {
    name: "animate with xlink href",
    text: wrap(
      `<rect id="r" width="1" height="1"/><animate xmlns:xlink="${XLINK}" xlink:href="#r" attributeName="width" values="1;2" dur="1s"/>`,
    ),
  },
  {
    name: "animate on root",
    text: '<svg viewBox="0 0 10 10"><animate attributeName="width" values="1;2" dur="1s"/></svg>',
  },
  {
    name: "animate at top is root child of animation",
    text: wrap(
      '<animate attributeName="width" values="1;2" dur="1s"><animate attributeName="width" values="1;2" dur="1s"/></animate>',
    ),
  },
  {
    name: "animateTransform",
    text: wrap(
      '<rect width="1" height="1"><animateTransform attributeName="transform" type="rotate" values="0 5 5;360 5 5" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateTransform without type",
    text: wrap(
      '<rect width="1" height="1"><animateTransform attributeName="transform" values="0;1" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateTransform without attributeName",
    text: wrap(
      '<rect width="1" height="1"><animateTransform type="rotate" values="0;1" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateTransform wrong target",
    text: wrap(
      '<rect width="1" height="1"><animateTransform attributeName="width" type="rotate" values="0;1" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateTransform bad values",
    text: wrap(
      '<rect width="1" height="1"><animateTransform attributeName="transform" type="rotate" values="a;b" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateTransform to and by",
    text: wrap(
      '<rect width="1" height="1"><animateTransform attributeName="transform" type="scale" from="1" to="2" by="1" dur="2s"/></rect>',
    ),
  },
  {
    name: "animateMotion path",
    text: wrap('<rect width="1" height="1"><animateMotion path="M0 0L5 5" dur="1s"/></rect>'),
  },
  {
    name: "animateMotion mpath",
    text: wrap(
      '<path id="p" d="M0 0L5 5"/><rect width="1" height="1"><animateMotion dur="1s"><mpath href="#p"/></animateMotion></rect>',
    ),
  },
  {
    name: "animateMotion mpath to non path",
    text: wrap(
      '<g id="p"/><rect width="1" height="1"><animateMotion dur="1s"><mpath href="#p"/></animateMotion></rect>',
    ),
  },
  {
    name: "animateMotion mpath external",
    text: wrap(
      '<rect width="1" height="1"><animateMotion dur="1s"><mpath href="https://evil.example/#p"/></animateMotion></rect>',
    ),
  },
  {
    name: "animateMotion values",
    text: wrap('<rect width="1" height="1"><animateMotion values="0,0;5,5" dur="1s"/></rect>'),
  },
  {
    name: "animateMotion bad values",
    text: wrap('<rect width="1" height="1"><animateMotion values="0;5" dur="1s"/></rect>'),
  },
  {
    name: "animateMotion by and from",
    text: wrap(
      '<rect width="1" height="1"><animateMotion from="0,0" to="5,5" by="1,1" dur="1s"/></rect>',
    ),
  },
  {
    name: "animateMotion on root without href",
    text: '<svg viewBox="0 0 10 10"><animateMotion path="M0 0" dur="1s"/></svg>',
  },
  {
    name: "animateMotion with href",
    text: wrap(
      '<rect id="r" width="1" height="1"/><animateMotion href="#r" path="M0 0L1 1" dur="1s"/>',
    ),
  },
  {
    name: "animateMotion with bad href",
    text: wrap('<animateMotion href="#r" path="M0 0L1 1" dur="1s"/>'),
  },
  {
    name: "animateMotion rotate",
    text: wrap(
      '<rect width="1" height="1"><animateMotion path="M0 0" rotate="auto-reverse" dur="1s"/></rect>',
    ),
  },
  {
    name: "animateMotion attributeName",
    text: wrap(
      '<rect width="1" height="1"><animateMotion attributeName="x" path="M0 0" dur="1s"/></rect>',
    ),
  },
  {
    name: "mpath in animate",
    text: wrap(
      '<path id="p" d="M0 0"/><rect width="1" height="1"><animate attributeName="x" values="1;2" dur="1s"><mpath href="#p"/></animate></rect>',
    ),
  },
  {
    name: "begin syncbase to animation",
    text: wrap(
      '<rect width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s"/><animate attributeName="y" values="1;2" dur="1s" begin="a1.end+1s"/></rect>',
    ),
  },
  {
    name: "begin syncbase to non animation",
    text: wrap(
      '<rect id="r" width="1" height="1"><animate attributeName="y" values="1;2" dur="1s" begin="r.end"/></rect>',
    ),
  },
  {
    name: "begin syncbase repeat",
    text: wrap(
      '<rect width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s"/><animate attributeName="y" values="1;2" dur="1s" begin="a1.repeat(2)"/></rect>',
    ),
  },
  {
    name: "begin syncbase repeat bad",
    text: wrap(
      '<rect width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s"/><animate attributeName="y" values="1;2" dur="1s" begin="a1.repeat(x)"/></rect>',
    ),
  },
  {
    name: "begin event click",
    text: wrap(
      '<rect id="r" width="1" height="1"><animate attributeName="y" values="1;2" dur="1s" begin="click"/><animate attributeName="x" values="1;2" dur="1s" begin="r.click+2s"/></rect>',
    ),
  },
  {
    name: "begin event unknown",
    text: wrap(
      '<rect id="r" width="1" height="1"><animate attributeName="y" values="1;2" dur="1s" begin="r.keydown"/></rect>',
    ),
  },
  {
    name: "begin multiple tokens",
    text: wrap(
      '<rect id="r" width="1" height="1"><animate id="a1" attributeName="y" values="1;2" dur="1s" begin="0s; 2s ; indefinite ; click"/><animate attributeName="x" values="1;2" dur="1s" begin=" a1.begin ; a1.end - 1s ; r.mouseover "/></rect>',
    ),
  },
  {
    name: "begin undefined reference",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="y" values="1;2" dur="1s" begin="ghost.begin"/></rect>',
    ),
  },
  {
    name: "begin external reference",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="y" values="1;2" dur="1s" begin="https://evil.example/.begin"/></rect>',
    ),
  },
  {
    name: "dur variants",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="y" values="1;2" dur="00:00:05"/><animate attributeName="x" values="1;2" dur="5:30.5"/><animate attributeName="x" values="1;2" dur="1.5min"/><animate attributeName="x" values="1;2" dur="2h"/><animate attributeName="x" values="1;2" dur="100ms"/><animate attributeName="x" values="1;2" dur="media"/><animate attributeName="x" values="1;2" dur="-1s"/><animate attributeName="x" values="1;2" dur="1:2:3"/><animate attributeName="x" values="1;2" dur="1:75"/></rect>',
    ),
  },
  {
    name: "repeatCount variants",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="x" values="1;2" dur="1s" repeatCount="2.5"/><animate attributeName="x" values="1;2" dur="1s" repeatCount="0"/><animate attributeName="x" values="1;2" dur="1s" repeatCount="-1"/><animate attributeName="x" values="1;2" dur="1s" repeatCount="indefinite"/></rect>',
    ),
  },
  {
    name: "keyTimes and keySplines",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="x" values="1;2;3" keyTimes="0;0.5;1" calcMode="spline" keySplines="0 0 1 1;0.5 0 0.5 1" dur="1s"/><animate attributeName="x" values="1;2" keyTimes="0;2" dur="1s"/><animate attributeName="x" values="1;2" calcMode="spline" keySplines="0 0 1;1" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate from to by",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="x" from="1" to="2" by="1" dur="1s"/><animate attributeName="fill" to="red"/><animate attributeName="fill" to="url(#g)"/><animate attributeName="fill" to="javascript:x"/></rect><linearGradient id="g"/>',
    ),
  },
  {
    name: "animate fill attribute",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="x" values="1;2" dur="1s" fill="freeze"/><set attributeName="x" to="3" fill="remove"/></rect>',
    ),
  },
  {
    name: "animate attributeType",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="x" attributeType="XML" values="1;2" dur="1s"/><animate attributeName="x" attributeType="bad" values="1;2" dur="1s"/></rect>',
    ),
  },
  {
    name: "set with disallowed attributes",
    text: wrap(
      '<rect width="1" height="1"><set attributeName="x" to="1" values="1;2" calcMode="linear" additive="sum" keyTimes="0;1"/></rect>',
    ),
  },
  {
    name: "animate attributeName with padding",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName=" x " values="1;2" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate attributeName entity",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="&#120;" values="1;2" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate attributeName id",
    text: wrap(
      '<rect width="1" height="1"><animate attributeName="id" values="a;b" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate attributeName on unsupported target",
    text: wrap('<g><animate attributeName="width" values="1;2" dur="1s"/></g>'),
  },
  {
    name: "animate url values",
    text: wrap(
      '<defs><clipPath id="c"/></defs><rect width="1" height="1"><animate attributeName="clip-path" values="url(#c);none;url(#nope)" dur="1s"/></rect>',
    ),
  },
  {
    name: "animate href values on use",
    text: wrap(
      '<g id="a"/><g id="b"/><use href="#a"><animate attributeName="href" values="#a;#b" dur="1s"/></use>',
    ),
  },
  { name: "animate id list", text: wrap('<g id="a"/><g id="b" aria-labelledby="a b"/>') },
  {
    name: "aria attributes",
    text: wrap(
      '<g id="a" aria-label="x" aria-hidden="true" aria-describedby="a" role="img" tabindex="0" focusable="false"/>',
    ),
  },
  {
    name: "aria bad",
    text: wrap('<g aria-hidden="maybe" tabindex="1.5" aria-labelledby="missing"/>'),
  },
  {
    name: "text lang attributes",
    text: wrap(
      '<text lang="ja" systemLanguage="ja,en" requiredFeatures="x" requiredExtensions="y" externalResourcesRequired="true">x</text>',
    ),
  },
  {
    name: "svg version attributes",
    text: '<svg version="1.1" baseProfile="full" viewBox="0 0 10 10" preserveAspectRatio="xMidYMid slice" width="10" height="10" x="1" y="1"/>',
  },
  { name: "svg bad viewBox", text: '<svg viewBox="0 0 0 10"/>' },
  { name: "svg viewBox variants", text: '<svg viewBox="0,0,10,10"/>' },
  {
    name: "svg preserveAspectRatio variants",
    text: wrap(
      '<symbol preserveAspectRatio="defer none"/><symbol preserveAspectRatio="xMinYMin meet"/><symbol preserveAspectRatio="none meet"/><symbol preserveAspectRatio="XMINYMIN"/>',
    ),
  },
  {
    name: "paint variants",
    text: wrap(
      '<rect width="1" height="1" fill="#abc" stroke="#aabbccdd"/><rect fill="RED"/><rect fill="rgb(1 2 3 / 50%)"/><rect fill="rgba(1,2,3,0.5)"/><rect fill="hsl(120deg 50% 50%)"/><rect fill="color(display-p3 1 0 0)"/><rect fill="var(--x)"/><rect fill="var( --x-y_z )"/><rect fill="var(x)"/><rect fill="var(--)"/><rect fill="none"/><rect fill="context-fill"/><rect fill="url(#g)"/><linearGradient id="g"/><rect fill="URL(#g)"/><rect fill="url( \'#g\' )"/><rect fill="url(\'#g)"/><rect fill="url(https://evil.example/x)"/><rect fill="#abcd1"/><rect fill="expression(alert(1))"/><rect fill="currentcolor"/><rect fill="transparent"/>',
    ),
  },
  {
    name: "paint kelvin sign",
    text: wrap(
      '<rect fill="\u212Aelvin"/><rect fill="UR\u212A(#g)"/><rect fill="r\u017Fb(1,2,3)"/>',
    ),
  },
  {
    name: "color functions bad",
    text: wrap(
      '<rect fill="rgb(1 2)"/><rect fill="rgb(a b c)"/><rect fill="color(foo 1 2 3)"/><rect fill="color(srgb 1 2)"/><rect fill="color(srgb 1 2 3 / 0.5)"/><rect fill="hwb(1deg 2% 3%)"/><rect fill="oklch(0.5 0.1 120)"/>',
    ),
  },
  {
    name: "length variants",
    text: wrap(
      '<rect x="1px" y="-1.5e1em" width="+.5%" height="5Q"/><rect width="1e" height="1"/><rect width="1 " height=" 1"/><rect width="1pxx" height="1"/><rect width="-1" height="1"/><rect width="1e+2" height="1E-2"/><rect width="." height="1"/><rect width="1." height="1"/>',
    ),
  },
  {
    name: "number overflow",
    text: wrap('<rect width="1e999" height="1"/><rect width="1e309" height="1"/>'),
  },
  {
    name: "stroke attributes",
    text: wrap(
      '<rect width="1" height="1" stroke-width="2" stroke-dasharray="1, 2 3" stroke-dashoffset="1" stroke-miterlimit="4" stroke-linecap="round" stroke-linejoin="bevel" opacity="50%" fill-opacity=".5" stroke-opacity="1" fill-rule="evenodd"/><rect stroke-width="-1"/><rect stroke-dasharray="none"/><rect stroke-dasharray="1,-2"/><rect opacity="-1"/><rect opacity="5%%"/>',
    ),
  },
  {
    name: "transform variants",
    text: wrap(
      '<g transform="translate(1,2) scale(2) rotate(45 1 1) skewX(1) skewY(2) matrix(1 0 0 1 0 0)"/><g transform="none"/><g transform=""/><g transform="translate(1,2) ,"/><g transform="foo(1)"/><g transform="rotate(1 2)"/><g transform="translate(1"/><g transform="translate()"/><g transform=" translate(1) "/>',
    ),
  },
  {
    name: "font attributes",
    text: wrap(
      '<text font-family="Noto Sans JP, \'Hiragino Sans\', sans-serif" font-size="12px" font-weight="700" font-style="italic" letter-spacing="1" word-spacing="normal" baseline-shift="sub" text-anchor="middle" dominant-baseline="central" x="1" y="2" dx="1 2" dy="3" rotate="1 2" textLength="10" lengthAdjust="spacing">x</text><text font-family="url(https://evil.example/f)"/><text font-family="a\\\\b"/><text font-family="&quot;a"/><text font-size="huge"/><text font-weight="1001"/><text font-weight="0"/>',
    ),
  },
  {
    name: "textPath variants",
    text: wrap(
      '<path id="p" d="M0 0L5 5"/><g id="notpath"/><text><textPath href="#p" startOffset="10%" method="align" spacing="exact" side="left" path="M0 0">x</textPath></text><text><textPath href="#notpath">x</textPath></text><text><textPath href="#missing">x</textPath></text><text><textPath href="https://evil.example/">x</textPath></text>',
    ),
  },
  {
    name: "path data",
    text: wrap(
      '<path d="M0 0L10 10zM1e3,2e-3 C1 2 3 4 5 6"/><path d="M0 0 url(x)"/><path d="javascript:alert(1)"/><path d=""/><path d="  "/><path d="M0 0\u000bL1 1"/><path d="M0 0\fL1 1"/>',
    ),
  },
  {
    name: "polygon points",
    text: wrap(
      '<polygon points="0,0 1,1 2,0"/><polygon points="1"/><polygon points=""/><polygon points="1 2 3"/><polyline points="1,2,3,4"/>',
    ),
  },
  {
    name: "filter elements",
    text: wrap(
      '<filter id="f" x="0" y="0" width="1" height="1" filterUnits="userSpaceOnUse" primitiveUnits="objectBoundingBox" filterRes="1 2"><feBlend in="SourceGraphic" in2="BackgroundImage" mode="multiply" result="a"/><feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/><feComposite operator="arithmetic" k1="1" k2="2" k3="3" k4="4"/><feConvolveMatrix order="3" kernelMatrix="1 2 3 4 5 6 7 8 9" divisor="1" bias="0" targetX="1" targetY="1" edgeMode="wrap" preserveAlpha="true" kernelUnitLength="1"/><feDiffuseLighting surfaceScale="1" diffuseConstant="1"><feDistantLight azimuth="1" elevation="2"/></feDiffuseLighting><feSpecularLighting specularConstant="1" specularExponent="2"><fePointLight x="1" y="2" z="3"/><feSpotLight x="1" y="2" z="3" pointsAtX="1" pointsAtY="2" pointsAtZ="3" specularExponent="1" limitingConeAngle="30"/></feSpecularLighting><feDisplacementMap scale="1" xChannelSelector="R" yChannelSelector="G" in2="a"/><feDropShadow dx="1" dy="2" stdDeviation="3"/><feFlood x="1"/><feGaussianBlur stdDeviation="1 2" edgeMode="none"/><feImage href="#f" preserveAspectRatio="none"/><feMerge><feMergeNode in="a"/></feMerge><feMorphology operator="erode" radius="1"/><feOffset dx="1" dy="2"/><feTile/><feTurbulence baseFrequency="0.1" numOctaves="2" seed="1" stitchTiles="stitch" type="turbulence"/><feComponentTransfer><feFuncA type="linear" slope="1" intercept="0"/><feFuncR type="table" tableValues="0 1"/><feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncB type="discrete" tableValues="0 1"/></feComponentTransfer></filter>',
    ),
  },
  {
    name: "filter bad",
    text: wrap(
      '<filter id="f"><feImage href="https://evil.example/x.png"/><feImage xlink:href="x"/><feTurbulence numOctaves="0"/><feTurbulence numOctaves="+3"/><feTurbulence numOctaves="-1"/><feConvolveMatrix targetX="1.5" order="-1"/><feOffset in="a b"/></filter>',
    ),
  },
  {
    name: "integer variants",
    text: wrap(
      '<g tabindex="+5"/><g tabindex="-0"/><g tabindex="9223372036854775807"/><g tabindex="9223372036854775808"/><g tabindex=" 5 "/><g tabindex="5.0"/><g tabindex="٣"/>',
    ),
  },
  {
    name: "unicode digits and spaces",
    text: wrap(
      '<rect width="１" height="1"/><rect width="1\u00a0" height="1"/><rect width="1\u2003"/><rect width="\ufeff1"/>',
    ),
  },
  {
    name: "unicode id characters",
    text: wrap(
      '<g id="a\u00b2"/><g id="ǅ"/><g id="٣"/><g id="a\u0301"/><g id="Ⅷ"/><g id="a\u200db"/>',
    ),
  },
  {
    name: "marker and pattern and mask",
    text: wrap(
      '<defs><marker id="m" markerUnits="userSpaceOnUse" orient="30deg" refX="1" refY="2" markerWidth="3" markerHeight="3" viewBox="0 0 1 1"/><pattern id="p" patternUnits="userSpaceOnUse" patternContentUnits="objectBoundingBox" patternTransform="rotate(5)" x="0" y="0" width="1" height="1" href="#q"/><pattern id="q"/><mask id="k" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" mask-type="alpha"/><symbol id="s" viewBox="0 0 1 1" refX="1" refY="1"/><clipPath id="c" clipPathUnits="userSpaceOnUse"/><linearGradient id="l" x1="0" y1="0" x2="1" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(2)" spreadMethod="reflect" href="#r"/><radialGradient id="r" cx="1" cy="1" r="1" fx="1" fy="1" fr="0"/><stop offset="0"/></defs><rect marker-start="url(#m)" mask="url(#k)" clip-path="url(#c)" filter="url(#nope)"/><use href="#s" x="1" y="1" width="1" height="1"/>',
    ),
  },
  {
    name: "pointer and misc presentation",
    text: wrap(
      '<rect pointer-events="all" paint-order="stroke fill markers" vector-effect="non-scaling-stroke" shape-rendering="crispEdges" color-interpolation-filters="linearRGB" visibility="hidden" display="none" overflow="hidden" direction="rtl" unicode-bidi="plaintext" writing-mode="tb-rl" glyph-orientation-vertical="90deg" clip="rect(1px, auto, 2px, 3px)" transform-origin="1 2" color="red" stop-color="red" flood-color="red" lighting-color="red" font-size-adjust="1"/><rect clip="rect(1px)"/><rect paint-order="fill fill"/><rect pointer-events="visibleFill"/>',
    ),
  },
  {
    name: "switch and title desc",
    text: wrap('<switch><title>t</title><desc>d</desc><g systemLanguage="ja"/></switch>'),
  },
  {
    name: "view element",
    text: wrap(
      '<view id="v" viewBox="0 0 1 1" preserveAspectRatio="none"/><a href="#v" target="_self"/><a href="#v" target="_blank"/>',
    ),
  },
  { name: "a href with other target", text: wrap('<a href="#v" target="_top"/><g id="v"/>') },
  {
    name: "use with width height",
    text: wrap(
      '<g id="a"/><use href="#a" x="1" y="1" width="1" height="1" transform="translate(1)"/>',
    ),
  },
  { name: "deep nesting 50", text: nested(50) },
  { name: "deep nesting 1000", text: nested(1000) },
  { name: "deep nesting 4000", text: nested(4000, '<rect onclick="x"/>') },
  { name: "deep nesting 9000", text: nested(9000) },
  { name: "deep nesting 9990", text: nested(9990) },
  { name: "deep nesting node limit exact", text: nested(9998) },
  { name: "deep nesting node limit exceeded by one", text: nested(9999) },
  { name: "deep nesting over node limit", text: nested(10001) },
  { name: "deep nesting unclosed", text: `<svg>${"<g>".repeat(500)}` },
  { name: "wide document under limit", text: wrap("<g/>".repeat(5000)) },
  { name: "wide document at limit", text: wrap("<g/>".repeat(9998)) },
  { name: "wide document over limit", text: wrap("<g/>".repeat(9999)) },
  { name: "wide document well over limit", text: wrap("<g/>".repeat(20000)) },
  { name: "comments at limit", text: wrap("<!--a-->".repeat(9998)) },
  { name: "comments over limit", text: wrap("<!--a-->".repeat(9999)) },
  { name: "text nodes at limit", text: wrap("a<g/>".repeat(4999)) },
  { name: "text nodes over limit", text: wrap("a<g/>".repeat(5000)) },
  {
    name: "text and comment merging",
    text: wrap("<text>a<![CDATA[b]]>c&amp;d</text>".repeat(2400)),
  },
  { name: "empty cdata nodes", text: wrap("<![CDATA[]]><g/>".repeat(4999)) },
  { name: "empty cdata nodes over limit", text: wrap("<![CDATA[]]><g/>".repeat(5000)) },
  { name: "problems in many elements", text: wrap('<rect onclick="x"/>'.repeat(300)) },
  {
    name: "long attribute whitespace",
    text: wrap(`<rect width${" ".repeat(300)}=${" ".repeat(300)}"1" height="1"/>`),
  },
  {
    name: "long attribute whitespace attributeName",
    text: wrap(
      `<rect width="1" height="1"><animate attributeName${" ".repeat(300)}= " x " values="1;2" dur="1s"/></rect>`,
    ),
  },
  {
    name: "wide whitespace around equals short",
    text: wrap(
      `<rect width${" ".repeat(250)}=${" ".repeat(4)}"1" height="1"><animate attributeName${" ".repeat(250)}=${" ".repeat(4)}" x " values="1;2" dur="1s"/></rect>`,
    ),
  },
  {
    name: "ids need namespacing",
    text: wrap(
      '<defs><linearGradient id="g1"/><clipPath id="c1"/><path id="p1" d="M0 0L5 5"/></defs><rect fill="url(#g1)" clip-path="url(&quot;#c1&quot;)" width="1" height="1"><animate id="a1" attributeName="x" values="1;2" dur="1s" begin="0s; a2.end+1s; click"/></rect><circle id="a2" r="1"><animate attributeName="fill" values="url(#g1);red" dur="1s" begin="a1.begin"/><animateMotion dur="1s"><mpath href="#p1"/></animateMotion></circle><use href="#p1" aria-labelledby="g1 c1"/>',
    ),
  },
  {
    name: "ids with prefixed svg and xlink",
    text: `<s:svg xmlns:s="${SVG}" xmlns:x="${XLINK}"><s:defs><s:path id="p" d="M0 0"/></s:defs><s:use x:href="#p"/><s:rect><s:animate attributeName="x:href" values="1"/></s:rect></s:svg>`,
  },
  {
    name: "ids with animate href values",
    text: wrap(
      '<a id="x" href="#a"><animate attributeName="href" values="#a; #b ;#a" dur="1s"/></a><g id="a"/><g id="b"/>',
    ),
  },
  {
    name: "ids with begin tokens needing whitespace trim",
    text: wrap(
      '<rect id="r" width="1" height="1"/><animate id="a1" href="#r" attributeName="x" values="1;2" dur="1s" begin=" 1s ; r.click ;a1.end + 2s "/>',
    ),
  },
  {
    name: "id with quote chars in value",
    text: wrap('<g id="a"/><rect fill=\'url("#a")\'/><rect fill="url(\'#a\')"/>'),
  },
  {
    name: "ids with comments and cdata",
    text: wrap('<!-- c --><g id="a"><![CDATA[x]]></g><use href="#a"/>'),
  },
  {
    name: "svg prefix namespace and id",
    text: `<s:svg xmlns:s="${SVG}"><s:g id="a"/><s:use href="#a"/></s:svg>`,
  },
  {
    name: "many ids",
    text: wrap(
      `${Array.from({ length: 1100 }, (_, i) => `<g id="i${i}"/>`).join("")}<use href="#i1099"/>`,
    ),
  },
  {
    name: "xmlns declarations on children",
    text: wrap(
      `<g xmlns="${SVG}" xmlns:xlink="${XLINK}" xmlns:other="urn:o"><rect xmlns="${SVG}" width="1" height="1"/></g>`,
    ),
  },
  {
    name: "xmlns single quoted and spaced",
    text: `<svg  xmlns = '${SVG}'  xmlns:xlink = "${XLINK}"  viewBox="0 0 10 10"  />`,
  },
  {
    name: "xmlns in the middle of attributes",
    text: `<svg viewBox="0 0 10 10" xmlns="${SVG}" width="1" xmlns:xlink="${XLINK}" height="1"/>`,
  },
  {
    name: "xmlns:xml removed",
    text: `<svg xmlns:xml="http://www.w3.org/XML/1998/namespace" xml:space="preserve"><text xml:space="preserve">x</text></svg>`,
  },
  {
    name: "xmlns on prefixed root default",
    text: `<s:svg xmlns:s="${SVG}" xmlns="${SVG}"><s:g/><g/></s:svg>`,
  },
  {
    name: "prefixed root default is other",
    text: `<s:svg xmlns:s="${SVG}" xmlns="urn:o" xmlns:xlink="${XLINK}"/>`,
  },
  {
    name: "self closing prefixed child",
    text: `<s:svg xmlns:s="${SVG}"><s:g/><s:g ></s:g ></s:svg>`,
  },
  { name: "gt in text and attributes", text: wrap('<text class="a>b">x > y ]] > z</text>') },
  { name: "text edits with gt after comment", text: wrap("<text>a<!---->></text>") },
  { name: "quote chars in text", text: wrap('<text>it\'s "quoted"</text>') },
  { name: "tab in whitespace", text: "<svg\tviewBox='0 0 1 1'>\t</svg>" },
  { name: "trailing newline", text: '<svg viewBox="0 0 10 10"/>\n' },
  { name: "tabs and newline trimming", text: '\n\t \n<svg viewBox="0 0 10 10"/>\n\t \n' },
  { name: "form feed outside root", text: '\f<svg viewBox="0 0 10 10"/>' },
  { name: "nel outside root", text: '\u0085<svg viewBox="0 0 10 10"/>' },
  { name: "nbsp outside root", text: '\u00a0<svg viewBox="0 0 10 10"/>' },
  { name: "lone surrogate in text", text: wrap("<text>\ud800</text>") },
  { name: "lone surrogate in attribute", text: wrap('<rect class="\udc00" onclick="\ud800"/>') },
  { name: "lone surrogate before problem", text: "<svg>\ud800<script/></svg>" },
  { name: "reserved attribute name chars", text: wrap('<rect wi$dth="1"/>') },
  { name: "quote inside tag for prolog scan", text: wrap("<rect class='<?x' width=\"1\"/>") },
  { name: "pi marker in attribute value", text: wrap('<rect class="<?x?>"/>') },
  { name: "doctype marker in attribute value", text: wrap("<rect class='<!DOCTYPE x>'/>") },
  { name: "doctype marker in text", text: wrap("<text>&lt;!DOCTYPE x&gt;</text>") },
  { name: "unbalanced quote hides pi", text: wrap('<rect class="x/><?pi x?><rect/>') },
  { name: "apostrophe text before pi", text: wrap("<text>it's</text><?pi x?>") },
  { name: "double colon attribute", text: wrap('<rect a:b:c="1"/>') },
  { name: "xmlns colon attribute alias", text: wrap('<g a:xmlns="urn:x"/>') },
  { name: "xmlns prefixed xmlns", text: wrap('<g xmlns:xmlns="urn:x"/>') },
  { name: "empty xmlns prefix value", text: wrap('<g xmlns:a=""/>') },
  { name: "xml prefix element", text: wrap("<xml:g/>") },
  { name: "xml prefix attribute unknown local", text: wrap('<g xml:foo="1"/>') },
  {
    name: "duplicate default namespace attributes",
    text: wrap('<g xmlns="urn:x" xmlns="urn:y"/>'),
  },
  { name: "prefix on both open and close", text: `<s:svg xmlns:s="${SVG}"><s:g></s:g></s:svg>` },
  { name: "close tag prefix mismatch", text: `<s:svg xmlns:s="${SVG}"><s:g></g></s:svg>` },
  { name: "close tag with attributes", text: wrap('<g></g a="1">') },
  { name: "close tag with junk", text: wrap("<g></g x>") },
  { name: "close tag unfinished", text: wrap("<g></g") },
  { name: "text between root and EOF in tag", text: "<svg><g" },
  { name: "lt in text", text: wrap("<text>a < b</text>") },
  { name: "lt eof", text: wrap("<text><") },
  { name: "bang unknown", text: wrap("<!x>") },
  { name: "bang eof", text: wrap("<!") },
  { name: "cdata prefix typo", text: wrap("<![cdata[x]]>") },
  { name: "comment typo", text: wrap("<!-x->") },
  { name: "tag closing at end of file", text: "<svg></svg" },
  { name: "tag closing at end of file with space", text: "<svg></svg " },
  { name: "name followed by weird char", text: wrap("<g$/>") },
  { name: "attribute name weird char", text: wrap('<g a$b="1"/>') },
  { name: "attribute value eof", text: wrap('<g a="1') },
  { name: "quote mismatch", text: wrap("<g a=\"1'/>") },
  { name: "equals missing", text: wrap('<g a "1"/>') },
  { name: "double equals", text: wrap('<g a=="1"/>') },
  { name: "non ascii after equals", text: wrap("<g a=é/>") },
  { name: "non ascii unexpected in tag", text: wrap("<g é/>") },
  { name: "non ascii where gt expected", text: wrap("<g/é>") },
  { name: "emoji where gt expected", text: wrap("<g/😀>") },
  { name: "cjk in close tag", text: wrap("<g></g図>") },
  { name: "cjk where space expected", text: wrap('<g a="1"図="2"/>') },
  { name: "cjk tag name", text: wrap("<図/>") },
  { name: "kanji ids and text", text: wrap('<g id="図"/><text>日本語</text><use href="#図"/>') },
];

export const baseDocuments: readonly string[] = [
  wrap(
    '<defs><linearGradient id="g"/><path id="p" d="M0 0L5 5"/></defs><g id="a" fill="url(#g)"><rect width="1" height="1" class="x&amp;y"/><!-- c --><text x="1" y="2">t<![CDATA[<u>]]>x</text></g><use href="#a"/><circle r="1"><animateMotion dur="1s"><mpath href="#p"/></animateMotion><animate attributeName="opacity" values="0;1" begin="0s;click" dur="1s"/></circle>',
  ),
  `<s:svg xmlns:s="${SVG}" xmlns:x="${XLINK}" viewBox="0 0 10 10"><s:defs><s:g id="a"/></s:defs><s:use x:href="#a"/></s:svg>`,
];

const MUTATION_INSERTS = [
  "<",
  ">",
  "&",
  '"',
  "'",
  ":",
  "/",
  "=",
  " ",
  "\u0001",
  "😀",
  "]]>",
  "--",
  "&#",
  "?",
  "!",
];

export function mutants(): Case[] {
  const cases: Case[] = [];
  baseDocuments.forEach((base, baseIndex) => {
    const step = Math.max(1, Math.floor(base.length / 60));
    for (let i = 0; i < base.length; i += step) {
      cases.push({
        name: `mutant ${baseIndex} delete ${i}`,
        text: base.slice(0, i) + base.slice(i + 1),
      });
      cases.push({ name: `mutant ${baseIndex} truncate ${i}`, text: base.slice(0, i) });
      for (const insert of MUTATION_INSERTS) {
        cases.push({
          name: `mutant ${baseIndex} insert ${JSON.stringify(insert)} at ${i}`,
          text: base.slice(0, i) + insert + base.slice(i),
        });
      }
    }
  });
  return cases;
}

const SAMPLE_NAMES = (() => {
  const source = readFileSync(new URL("crates/yomilo-tools/src/svg/policy.rs", root), "utf8");
  const names = new Set<string>();
  for (const match of source.matchAll(/"([A-Za-z][A-Za-z0-9-]*)"/g)) {
    if (match[1] !== undefined) names.add(match[1]);
  }
  for (const extra of ["style", "onclick", "onload", "href", "src", "xmlns", "data", "action"]) {
    names.add(extra);
  }
  return [...names].sort();
})();

const PROBE_VALUES = [
  "~~~",
  "-1",
  "1",
  "0.5 0.5 1 2",
  "#a",
  "none",
  "x",
  "",
  "red",
  "1s",
  "url(#a)",
  "1;2",
];

const PROBE_ELEMENTS = (() => {
  const source = readFileSync(new URL("crates/yomilo-tools/src/svg/policy.rs", root), "utf8");
  const block = /pub\(super\) const ELEMENTS: &\[&str\] = &\[([\s\S]*?)\n\];/.exec(source);
  const names = [...(block?.[1] ?? "").matchAll(/"([A-Za-z]+)"/g)].map((match) => match[1] ?? "");
  return [...names, "script", "style", "foreignObject", "image", "font-face"];
})();

const ANIMATION_ELEMENTS = new Set([
  "animate",
  "animateTransform",
  "animateMotion",
  "set",
  "mpath",
]);

export function policyMatrix(): Case[] {
  const cases: Case[] = [];
  for (const element of PROBE_ELEMENTS) {
    for (const value of PROBE_VALUES) {
      const attributes = SAMPLE_NAMES.filter((name) => name !== "xmlns")
        .map((name) => `${name}="${value}"`)
        .join(" ");
      const tag = `<${element} ${attributes}/>`;
      const body = ANIMATION_ELEMENTS.has(element)
        ? `<defs><path id="a" d="M0 0"/></defs><rect id="r" width="1" height="1">${tag}</rect>`
        : `<defs><path id="a" d="M0 0"/></defs>${tag}`;
      cases.push({ name: `matrix ${element} value ${JSON.stringify(value)}`, text: wrap(body) });
    }
  }
  return cases;
}

const MUTATION_ALPHABET = [
  "<",
  ">",
  "&",
  '"',
  "'",
  "/",
  "=",
  ":",
  ";",
  "!",
  "-",
  "?",
  "[",
  "]",
  "#",
  " ",
  "\t",
  "\n",
  "\r",
  "a",
  "x",
  "0",
  "é",
  "図",
  "😀",
  "\u0001",
  "￾",
  " ",
  "&amp;",
  "&#x41;",
  "&nbsp;",
  "<!--",
  "-->",
  "<![CDATA[",
  "]]>",
  "xmlns:",
  "xlink:href=",
  "href=",
  "url(#",
  "id=",
  "1e",
  "px",
  "%",
  "+",
  ".",
  ",",
  "url(#a)",
  "#a",
  "a.begin",
  "a.end+1s",
  "a.repeat(2)",
  "click",
  "5s",
  "0.5",
  "indefinite",
  ";",
  "(",
  ")",
  "rotate(",
  "translate(1 2)",
  "M0 0",
  "var(--x)",
  "rgb(",
  "none",
  "auto",
  "href",
  "attributeName=",
  "values=",
  "begin=",
  "a",
  "\u0085",
  "\u212A",
];

export function randomMutants(count: number, bases: readonly string[]): Case[] {
  let state = 0x2545f491;
  const next = (limit: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 0x100000000) * limit);
  };
  const cases: Case[] = [];
  for (let index = 0; index < count; index += 1) {
    let text = bases[next(bases.length)] as string;
    const operations = 1 + next(3);
    for (let operation = 0; operation < operations; operation += 1) {
      const at = next(text.length + 1);
      switch (next(5)) {
        case 0:
          text =
            text.slice(0, at) +
            (MUTATION_ALPHABET[next(MUTATION_ALPHABET.length)] as string) +
            text.slice(at);
          break;
        case 1:
          text = text.slice(0, at) + text.slice(at + 1 + next(3));
          break;
        case 2:
          text =
            text.slice(0, at) +
            (MUTATION_ALPHABET[next(MUTATION_ALPHABET.length)] as string) +
            text.slice(at + 1);
          break;
        case 3: {
          const length = 1 + next(12);
          text = text.slice(0, at) + text.slice(at, at + length) + text.slice(at);
          break;
        }
        default:
          text = text.slice(0, at);
      }
    }
    cases.push({ name: `random mutant ${index}`, text });
  }
  return cases;
}

const VALUE_TOKENS = [
  "0",
  "1",
  "-1",
  "+2",
  "0.5",
  ".5",
  "5.",
  "1e3",
  "1E-2",
  "1e",
  "1e+",
  "100%",
  "5px",
  "2em",
  "3Q",
  "90deg",
  "1turn",
  "1s",
  "500ms",
  "1min",
  "2h",
  "00:01",
  "1:02:03",
  "indefinite",
  "media",
  "auto",
  "none",
  "normal",
  "inherit",
  "currentColor",
  "red",
  "RED",
  "#fff",
  "#ffff",
  "#12345",
  "rgb(1 2 3)",
  "rgba(1,2,3,.5)",
  "hsl(1deg 2% 3%)",
  "color(srgb 1 2 3)",
  "var(--a)",
  "url(#a)",
  "url('#b')",
  'url("#a")',
  "url(#nope)",
  "url(http://x/)",
  "#a",
  "#b",
  "#nope",
  "http://x/",
  "javascript:1",
  "a.begin",
  "b.end+1s",
  "a.repeat(2)",
  "a.click",
  "click",
  "mouseover+1s",
  "M0 0L1 1z",
  "translate(1 2)",
  "rotate(5 1 2)",
  "matrix(1 0 0 1 0 0)",
  "scale(2)",
  "skewX(3)",
  "xMidYMid",
  "slice",
  "meet",
  "defer",
  "0 0 10 10",
  "0 0 0 0",
  "1,2,3,4",
  "1 2",
  "0;1",
  "0;0.5;1",
  "a;b",
  ";",
  " ",
  "\t",
  "\n",
  "&#10;",
  "&#x1;",
  "&amp;",
  "'",
  "x",
  "é",
  "rect(1px,2px,3px,4px)",
  "rect(auto 1 2 3)",
  "sans-serif",
  "'Noto Sans'",
  "bold",
  "700",
  "1000",
  "true",
  "false",
  "userSpaceOnUse",
  "round",
  "href",
  "opacity",
  "xlink:href",
  "transform",
  "fill",
  "x",
  "width",
];

export function valueFuzz(count: number): Case[] {
  const allowedNames = new Map<string, string[]>();
  let state = 0x1234567;
  const next = (limit: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 0x100000000) * limit);
  };
  const cases: Case[] = [];
  for (let index = 0; index < count; index += 1) {
    const element = PROBE_ELEMENTS[next(PROBE_ELEMENTS.length)] as string;
    const attributes: string[] = [];
    const amount = 1 + next(4);
    for (let item = 0; item < amount; item += 1) {
      let allowed = allowedNames.get(element);
      if (allowed === undefined) {
        allowed = SAMPLE_NAMES.filter((candidate) => attributeKind(element, candidate) !== null);
        allowedNames.set(element, allowed);
      }
      const pool = next(5) === 0 || allowed.length === 0 ? SAMPLE_NAMES : allowed;
      const name = pool[next(pool.length)] as string;
      if (name === "xmlns" || attributes.some((entry) => entry.startsWith(`${name}=`))) continue;
      let value = "";
      const tokens = 1 + next(5);
      for (let token = 0; token < tokens; token += 1) {
        const joiner = [" ", ";", ",", "", " "][next(5)] as string;
        value += (token > 0 ? joiner : "") + (VALUE_TOKENS[next(VALUE_TOKENS.length)] as string);
      }
      attributes.push(`${name}="${value.replaceAll('"', "&quot;")}"`);
    }
    const tag = `<${element} ${attributes.join(" ")}/>`;
    const body = ANIMATION_ELEMENTS.has(element)
      ? `<defs><path id="a" d="M0 0"/><g id="b"/><animate id="c" attributeName="x" to="1"/></defs><rect id="r" width="1" height="1">${tag}</rect>`
      : `<defs><path id="a" d="M0 0"/><g id="b"/><animate id="c" attributeName="x" to="1"/></defs>${tag}`;
    cases.push({ name: `value fuzz ${index}`, text: wrap(body) });
  }
  return cases;
}

export function generatedDocuments(count: number): Case[] {
  let state = 0x9e3779b9;
  const next = (limit: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 0x100000000) * limit);
  };
  const pick = <T>(items: readonly T[]): T => items[next(items.length)] as T;
  const cases: Case[] = [];
  for (let index = 0; index < count; index += 1) {
    const prefixed = next(4) === 0;
    const mixed = prefixed && next(3) === 0;
    const xlinkPrefix = pick(["xlink", "x", "xl"]);
    const declareXlink = next(4) !== 0;
    const quote = pick(['"', "'"]);
    const eq = pick(["=", " = ", "\n=\n", "\t="]);
    const gap = pick([" ", "  ", "\n", "\r\n", "\t"]);
    const tag = (name: string): string =>
      prefixed && !(mixed && next(2) === 0) ? `s:${name}` : name;
    const ids: string[] = [];
    const attr = (name: string, value: string): string =>
      `${gap}${name}${eq}${quote}${value.replaceAll(quote, quote === '"' ? "&quot;" : "&apos;")}${quote}`;
    const reference = (): string => (ids.length === 0 || next(40) === 0 ? "ghost" : pick(ids));
    const newId = (prefix: string): string => {
      const id = next(60) === 0 && ids.length > 0 ? pick(ids) : `${prefix}${ids.length}`;
      ids.push(id);
      return id;
    };
    const href = (id: string): string =>
      next(3) === 0 && declareXlink
        ? attr(`${xlinkPrefix}:href`, `#${id}`)
        : attr("href", `#${id}`);
    const animationIds: string[] = [];
    const anyAnimation = (): string =>
      animationIds.length === 0 || next(20) === 0 ? reference() : pick(animationIds);
    const timing = (): string =>
      pick([
        "0s",
        "click",
        `${anyAnimation()}.end+1s`,
        `${anyAnimation()}.begin`,
        `${reference()}.click`,
        `${anyAnimation()}.repeat(2)-1s`,
        "indefinite",
        `0s; ${anyAnimation()}.end ; click+2s`,
      ]);
    const leaf = (depth: number): string => {
      switch (next(14)) {
        case 0: {
          const id = newId("g");
          const inner =
            depth < 3 ? Array.from({ length: next(3) }, () => leaf(depth + 1)).join("") : "";
          return `<${tag("g")}${attr("id", id)}>${inner}</${tag("g")}>`;
        }
        case 1:
          return `<${tag("path")}${attr("id", newId("p"))}${attr("d", "M0 0L1 1")}/>`;
        case 2:
          return `<${tag("linearGradient")}${attr("id", newId("lg"))}/>`;
        case 3:
          return `<${tag("rect")}${attr("fill", `url(#${reference()})`)}${attr("width", "1")}${attr("height", "1")}${attr("clip-path", pick(["none", `url(#${reference()})`]))}/>`;
        case 4:
          return `<${tag("use")}${href(reference())}${attr("x", "1")}/>`;
        case 5:
          return `<${tag("text")}${attr("x", "1")}>${pick(["a", "a &amp; b", "<!-- c -->d", "<![CDATA[<x>]]>", "e > f", "日本", "&#x41;"])}</${tag("text")}>`;
        case 6: {
          const id = newId("an");
          animationIds.push(id);
          return `<${tag("rect")}${attr("width", "1")}${attr("height", "1")}><${tag("animate")}${attr("id", id)}${attr("attributeName", pick(["opacity", " opacity ", "x", "fill"]))}${attr("values", pick(["0;1", "1;0;1", "red;blue"]))}${attr("begin", timing())}${attr("dur", "1s")}/></${tag("rect")}>`;
        }
        case 7:
          return `<${tag("circle")}${attr("r", "1")}><${tag("animateMotion")}${attr("dur", "1s")}><${tag("mpath")}${href(next(10) === 0 ? reference() : "basepath1")}/></${tag("animateMotion")}></${tag("circle")}>`;
        case 8:
          return `<${tag("use")}${href(reference())}><${tag("set")}${attr("attributeName", "href")}${attr("to", `#${reference()}`)}${attr("begin", timing())}/></${tag("use")}>`;
        case 9:
          return pick(["<!-- note -->", "<!---->", "\n", "  \t ", "\r\n"]);
        case 10:
          return `<${tag("g")}${attr("aria-labelledby", `${reference()} ${reference()}`)}${attr("id", newId("lab"))}/>`;
        case 11:
          return `<${tag("a")}${href(reference())}><${tag("text")}>t</${tag("text")}></${tag("a")}>`;
        case 12:
          return `<${tag("rect")}${attr("width", "1")}${attr("height", "1")}><${tag("animate")}${attr("href", `#${reference()}`)}${attr("attributeName", "x")}${attr("to", "2")}${attr("dur", "1s")}/></${tag("rect")}>`;
        default:
          return `<${tag("use")}${href(reference())}><${tag("animate")}${attr("attributeName", pick(["href", `${xlinkPrefix}:href`]))}${attr("values", `#${reference()};#${reference()}`)}${attr("dur", "1s")}/></${tag("use")}>`;
      }
    };
    const preamble = `<${tag("defs")}><${tag("g")}${attr("id", newId("base"))}/><${tag("path")}${attr("id", newId("basepath"))}${attr("d", "M0 0L1 1")}/><${tag("rect")}${attr("width", "1")}${attr("height", "1")}><${tag("animate")}${attr("id", newId("baseanim"))}${attr("attributeName", "opacity")}${attr("values", "0;1")}${attr("dur", "1s")}/></${tag("rect")}></${tag("defs")}>`;
    animationIds.push(ids[2] as string);
    const children =
      preamble + Array.from({ length: 2 + next(9) }, () => leaf(0)).join(pick(["", "\n", " "]));
    const declarations = [
      prefixed
        ? ` xmlns:s=${quote}${SVG}${quote}`
        : next(2) === 0
          ? ` xmlns=${quote}${SVG}${quote}`
          : "",
      declareXlink && next(3) !== 0 ? ` xmlns:${xlinkPrefix}=${quote}${XLINK}${quote}` : "",
      next(5) === 0 ? ` xmlns:other=${quote}urn:other${quote}` : "",
    ].join("");
    const root = tag("svg");
    cases.push({
      name: `generated document ${index}`,
      text: `${pick(["", "\n", "<!-- head -->\n", "﻿"])}<${root}${declarations}${attr("viewBox", "0 0 10 10")}>${children}</${root}>${pick(["", "\n", " \n", "<!-- tail -->"])}`,
    });
  }
  return cases;
}
