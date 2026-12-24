import { expect, test } from "bun:test";
import { createYomilo, defineDirective } from "@yomilo/core";
import { image } from "@yomilo/directives/image";
import { createHtmlRenderer } from "@yomilo/html";
import { imageHtml } from "@yomilo/html/directives/image";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { elements, textOf } from "../utils/html.ts";
import { prepareSource, renderHtml, testInputs } from "../utils/prepare.ts";

const SOURCE = `---
description: 要約
published: "2026-08-06T21:00:00+09:00"
tags: [sample]
reviewer: "<Reviewer>"
ticket: INTERNAL-42
---

# Title

## Section

本文と\`mono\`。

### Details

:::fold{title="詳細を開く"}
詳細。
:::
`;

test("rendering preserves Unicode and authored whitespace in highlighted, plain and grouped code", async () => {
  const code = '// 日本語🙂\n\tconst message = "こんにちは🙂";  \n\nconsole.log(message);';
  const plain = "\tプレーン🙂  \n\n  末尾\t";
  const source = `# Code\n\n\`\`\`typescript\n${code}\n\`\`\`\n\n:::code-group\n\n\`\`\`typescript TS\n${code}\n\`\`\`\n\n\`\`\`text Text\n${plain}\n\`\`\`\n\n:::\n`;
  const document = await prepareSource(source, testInputs());
  const article = renderHtml(document);
  const root = fromHtmlIsomorphic(article.html, { fragment: true });
  const blocks = elements(root)
    .filter((element) => element.tagName === "pre")
    .map(textOf);
  expect(blocks).toEqual([code, code, plain]);
});

test("the body-only API shows all authored content without controls, icons or hidden parts", async () => {
  const inputs = testInputs();
  inputs.pages["https://example.com/"] = {
    title: { type: "failed", message: "offline" },
    icon: { type: "failed", message: "offline" },
  };
  const source = `${SOURCE}
:::callout{type="caution" label="caution"}
危険。
:::

:::code-group

\`\`\`typescript TS
const a = 1;
\`\`\`

\`\`\`text Plain
${"line\n".repeat(20)}\`\`\`

:::

::url-card{href="https://example.com/"}

:::svg{alt="Diagram" zoom}
<svg viewBox="0 0 10 10"><rect width="8" height="6" fill="currentColor" /></svg>
:::
`;
  const result = renderHtml(await prepareSource(source, inputs));
  expect(result.title).toBe("Title");
  expect(result.html).not.toMatch(/<(?:button|script|style|link)\b|\shidden\b|\sstyle=/);
  const text = textOf(fromHtmlIsomorphic(result.html, { fragment: true }));
  for (const authored of ["詳細を開く", "詳細。", "危険。", "TS", "const a = 1;", "Plain"]) {
    expect(text).toContain(authored);
  }
});

test("a rejected segment is shown as its raw source while the surrounding segments still render", async () => {
  const source = "## 節\n\nこれは[x](ftp://a)の<b>文</b>。\n\n- 後の項目\n";
  const html = renderHtml(await prepareSource(source, testInputs())).html;
  expect(html).toContain("<h2>節</h2>");
  expect(html).toContain('<p data-rejected="">これは[x](ftp://a)の&#x3C;b>文&#x3C;/b>。</p>');
  expect(html).toContain("<li>後の項目</li>");
});

test("a second title stays in the body as an h1 and only the first becomes the title", async () => {
  const result = renderHtml(await prepareSource("# 回答\n\n本文\n\n# まとめ\n", testInputs()));
  expect(result.title).toBe("回答");
  expect(result.html).toContain("<h1>まとめ</h1>");
});

test("a callout type outside note, warning and caution is not drawn even when the check is bypassed", async () => {
  const unchecked = createYomilo({
    directives: [
      defineDirective({
        name: "callout",
        content: "markdown",
        attributes: { type: { type: "string" }, label: { type: "string" } },
      }),
    ],
    rules: [],
  });
  const segments = await unchecked.prepare(
    unchecked.check(':::callout{type="tip x"}\n本文\n:::\n').segments,
  );
  expect(() => renderHtml(segments)).toThrow('Callout type "tip x"');
});

test("code tokens outside the code, reversed or splitting a surrogate pair are refused", async () => {
  const plain = createYomilo({ directives: [], rules: [] });
  const toHtml = createHtmlRenderer(plain, {});
  const { segments } = plain.check("```ts\n😀x\n```\n");
  const drawn = async (start: number, end: number) => {
    const ready = await plain.prepare(segments, {
      highlight: () => [{ start, end, role: "keyword" }],
    });
    return () => toHtml(ready);
  };
  expect((await drawn(0, 2))().html).toContain('<span data-code-role="keyword">😀</span>');
  for (const [start, end] of [
    [0, 4],
    [2, 1],
    [1, 3],
  ] as const) {
    expect(await drawn(start, end)).toThrow("Invalid code token range in code-block-001");
  }
});

const youtube = defineDirective({
  name: "youtube",
  content: "none",
  attributes: {
    id: { type: "string", required: true },
    title: { type: "string", required: true },
  },
});

test("a declared directive is drawn by the HTML renderer given for it", async () => {
  const yomilo = createYomilo({ directives: [youtube], rules: [] });
  const toHtml = createHtmlRenderer(yomilo, {
    youtube: (directive) => {
      const value = (name: string) =>
        directive.attributes.find((attribute) => attribute.name === name)?.value;
      return [
        {
          type: "element",
          tagName: "iframe",
          properties: {
            src: `https://www.youtube-nocookie.com/embed/${String(value("id"))}`,
            title: String(value("title")),
          },
          children: [],
        },
      ];
    },
  });
  const { segments } = yomilo.check('::youtube{id="dQw4w9WgXcQ" title="手順"}\n');
  const html = toHtml(await yomilo.prepare(segments, {})).html;
  expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
});

test("an id prefix given to the check reaches every id in the HTML", async () => {
  const yomilo = createYomilo({ directives: [youtube, image], rules: [] });
  const toHtml = createHtmlRenderer(yomilo, {
    image: imageHtml,
    youtube: () => [{ type: "element", tagName: "figure", properties: {}, children: [] }],
  });
  const { segments } = yomilo.check('## 節\n\n::youtube{id="dQw4w9WgXcQ" title="手順"}\n', {
    idPrefix: "p1-",
  });
  const html = toHtml(
    await yomilo.prepare(segments, {
      image: (src) => ({ type: "reference", reference: src }),
    }),
  ).html;
  expect(html).toContain('id="p1-section-01"');
  expect(html).toContain('id="p1-youtube-001"');
});

test("paragraphs of one list item stay apart", async () => {
  const { html } = renderHtml(await prepareSource("- a\n\n  b\n", testInputs()));
  expect(html).toContain("<li><p>a</p><p>b</p></li>");
});

test("loosely written Markdown is drawn without losing content or emitting raw HTML", async () => {
  const source = [
    "~~旧~~ <script>x</script> https://example.com/",
    "- [x] 済\n- [ ] 未",
    "3. 三\n4. 四",
    "| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 余り |",
    "#### 深い見出し",
    "![図](a.png)",
    "> # 引用の題",
  ].join("\n\n");
  const { html, title } = renderHtml(await prepareSource(source, testInputs()));
  expect(title).toBe("");
  for (const part of [
    "<del>旧</del>",
    "&#x3C;script>x",
    '<a href="https://example.com/">',
    '<input type="checkbox" checked disabled> 済',
    '<input type="checkbox" disabled> 未',
    '<ol start="3">',
    "<tr><td>1</td><td></td></tr>",
    "<td>余り</td>",
    "<h4>深い見出し</h4>",
    '<img src="a.png" alt="図">',
    "<blockquote><h1>引用の題</h1></blockquote>",
  ]) {
    expect(html).toContain(part);
  }
});
