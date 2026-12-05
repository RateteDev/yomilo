import { expect, test } from "bun:test";
import { createYomilo, defineDirective } from "@yomilo/core";
import { createHtmlRenderer } from "@yomilo/html";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { prepareSource, renderHtml, testInputs } from "../utils/prepare.js";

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
  expect(article.html).toContain('data-code-role="comment"');
  expect(article.html).toContain('data-code-role="keyword"');
  expect(article.html).not.toMatch(/<(?:pre|span)\b[^>]*\bstyle=/);
  const blocks: string[] = [];
  const visit = (node: typeof root | (typeof root.children)[number]): void => {
    if (node.type === "element" && node.tagName === "pre") {
      const content = (child: (typeof root.children)[number]): string => {
        if (child.type === "text") return child.value;
        return "children" in child ? child.children.map(content).join("") : "";
      };
      blocks.push(content(node));
    } else if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(root);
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
  expect(result.html.match(/<svg\b/g)).toHaveLength(1);
  expect(result.html).toMatch(
    /<details class="fold" id="fold-001"><summary>詳細を開く<\/summary><p>詳細。<\/p><\/details>/,
  );
  expect(result.html).toContain('<span class="code-group-label">TS</span>');
  expect(result.html).toContain('<span class="code-group-label">Plain</span>');
  expect(result.html).toContain('data-icon-state="failed"');
  expect(result.html).toContain('data-zoom=""');
  expect(result.html).toMatch(/class="callout caution"[^>]*><span class="callout-label">caution</);
});

test("a rejected segment is shown as its raw source while the surrounding segments still render", async () => {
  const source = "## 節\n\nこれは**重要。**次の<b>文</b>。\n\n- 後の項目\n";
  const html = renderHtml(await prepareSource(source, testInputs())).html;
  expect(html).toContain("<h2>節</h2>");
  expect(html).toContain('<p data-rejected="">これは**重要。**次の&#x3C;b>文&#x3C;/b>。</p>');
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

test("a code block without a language or label omits the empty header", async () => {
  const result = renderHtml(await prepareSource("```\nplain\n```\n", testInputs()));
  expect(result.html).not.toContain("code-block-header");
  expect(result.html).toContain('<pre class="code-block-body" tabindex="0">');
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
    [0, 1],
  ] as const) {
    expect(await drawn(start, end)).toThrow("Invalid code token range in code-block-001");
  }
});
