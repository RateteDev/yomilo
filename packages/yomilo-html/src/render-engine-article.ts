// hastのrawノードの型拡張は、このファイルから読む。利用側が配布物のTSソースを型検査するとき、
// 利用側のtsconfigからnode_modulesの別名経由で拡張だけを読むと、hastの解決先がずれて拡張が効かないため。
/// <reference path="./hast-raw.d.ts" />
import type { RenderBlockNode, RenderSegment } from "@yomilo/wasm";
import type { Element, ElementContent, Root } from "hast";
import { toHtml } from "hast-util-to-html";
import { type DirectiveOrigin, rehypeArticleStructure } from "./article-structure.js";
import { createHeadingIdGenerator, extractHeadingText } from "./heading-slug.js";
import { readEngineFrontmatter } from "./render-engine-frontmatter.js";
import {
  codeBlock,
  type DirectiveHtml,
  type DirectiveHtmlRenderers,
  element,
  inlineNodes,
  text,
  unreachable,
} from "./render-parts.js";
import { rehypeHeadingPhraseWrap, rehypeTableWrap } from "./render-tree-transforms.js";
import type { Diagnostic, Heading } from "./types.js";

export interface RenderArticleBodyResult {
  html: string;
  title: string;
  headings: Heading[];
  /** 項目の意味と必須条件は利用側が決める。 */
  frontmatter: unknown;
  diagnostics: Diagnostic[];
}

interface ArticleTree {
  root: Root;
  title: string;
  headings: Heading[];
  diagnostics: Diagnostic[];
}

/**
 * 操作子・装飾アイコン・本文を隠す指定を出さない。
 * 書き手の意図と取得の状態は属性へ残し、見せ方と操作は利用側のCSSとJSへ委ねる。
 */
function buildArticleTree(
  segments: RenderSegment[],
  directives: DirectiveHtmlRenderers,
): ArticleTree {
  const headingId = createHeadingIdGenerator();
  const headings: Heading[] = [];
  const diagnostics: Diagnostic[] = [];
  const seenSections = new Set<string>();
  let title = "";
  let seenTitle = false;
  const sequences = new Map<string, number>();
  const origins = new Map<Element, DirectiveOrigin>();

  const blocks = (nodes: RenderBlockNode[], tight = false): ElementContent[] =>
    nodes.flatMap((node) => {
      switch (node.kind) {
        case "title": {
          const content = inlineNodes(node.value.content);
          if (seenTitle) return [element("h1", {}, content)];
          seenTitle = true;
          title = content.map(extractHeadingText).join("");
          return [];
        }
        case "section-heading": {
          const { id, level, fold, content } = node.value;
          if (seenSections.has(id)) throw new Error(`Repeated section reference: ${id}`);
          seenSections.add(id);
          if (level === "h1") throw new Error("A section heading cannot be h1");
          const first = content[0];
          if (
            level === "h2" &&
            (fold !== "none" || (first?.kind === "text" && /^[>v] +(?=\S)/.test(first.value)))
          ) {
            throw new Error(
              "SectionCollapseMarker: only h3 subsections may have a collapse marker.",
            );
          }
          const depth = level === "h2" ? 2 : 3;
          const slug = headingId(depth);
          const heading = element(
            level,
            {
              ...(slug ? { id: slug } : {}),
              ...(depth === 3 && fold !== "none" ? { dataCollapse: fold } : {}),
            },
            inlineNodes(content),
          );
          if (slug) headings.push({ depth, slug, text: extractHeadingText(heading) });
          return [heading];
        }
        case "paragraph":
          return tight
            ? inlineNodes(node.value.content)
            : [element("p", {}, inlineNodes(node.value.content))];
        case "list":
          return [
            element(
              node.value.kind === "ordered" ? "ol" : "ul",
              {},
              node.value.items.map((item) =>
                element("li", {}, blocks(item.blocks, !node.value.spread)),
              ),
            ),
          ];
        case "quote":
          return [element("blockquote", {}, blocks(node.value.blocks))];
        case "thematic-break":
          return [element("hr")];
        case "code":
          return [codeBlock(node.value)];
        case "table": {
          const table = node.value;
          const row = (cells: typeof table.header.cells, tag: string): Element =>
            element(
              "tr",
              {},
              cells.map((cell, index) =>
                element(
                  tag,
                  table.align[index] && table.align[index] !== "unspecified"
                    ? { dataAlign: table.align[index] }
                    : {},
                  inlineNodes(cell.content),
                ),
              ),
            );
          return [
            element("table", {}, [
              element("thead", {}, [row(table.header.cells, "th")]),
              element(
                "tbody",
                {},
                table.rows.map((item) => row(item.cells, "td")),
              ),
            ]),
          ];
        }
        case "directive": {
          const render = directives[node.value.name];
          if (render === undefined) {
            throw new Error(`No HTML renderer is given for the directive "${node.value.name}"`);
          }
          const content = node.value.content;
          const origin = {
            name: node.value.name,
            container: content.kind === "blocks" || content.kind === "code-entries",
          };
          const rendered = render(node.value, {
            children: content.kind === "blocks" ? blocks(content.value) : [],
            diagnostics,
            sequence: (name) => {
              const count = sequences.get(name) ?? 0;
              sequences.set(name, count + 1);
              return count;
            },
          });
          for (const item of rendered) {
            if (item.type === "element") origins.set(item, origin);
          }
          return rendered;
        }
        default:
          return unreachable(node);
      }
    });

  const root: Root = {
    type: "root",
    children: segments.flatMap((segment): ElementContent[] => {
      switch (segment.content.kind) {
        case "frontmatter":
          return [];
        case "block":
          return blocks([segment.content.value]);
        case "rejected":
          // 規約に反したセグメントは部品にせず、原文をそのまま見せる。改行の保ち方はテーマが決める。
          return [element("p", { dataRejected: "" }, [text(segment.content.value.source)])];
        default:
          return unreachable(segment.content);
      }
    }),
  };
  rehypeTableWrap()(root);
  rehypeHeadingPhraseWrap()(root);
  rehypeArticleStructure(origins)(root);
  return { root, title, headings, diagnostics };
}

/** 本文のHTMLとフックだけを返す。CSS・JS・テーマを受け取らず、ページの枠も作らない。 */
export function renderArticleBody(
  segments: RenderSegment[],
  directives: DirectiveHtmlRenderers,
): RenderArticleBodyResult {
  const { root, title, headings, diagnostics } = buildArticleTree(segments, directives);
  return {
    html: toHtml(root, { allowDangerousHtml: true }),
    title,
    headings,
    frontmatter: readEngineFrontmatter(segments),
    diagnostics,
  };
}

export function createHtmlRenderer<N extends string>(
  yomilo: { readonly directiveNames: readonly N[] },
  directives: { readonly [K in N]: DirectiveHtml },
): (segments: RenderSegment[]) => RenderArticleBodyResult {
  const renderers: DirectiveHtmlRenderers = directives;
  for (const name of yomilo.directiveNames) {
    if (renderers[name] === undefined) {
      throw new Error(`No HTML renderer is given for the directive "${name}"`);
    }
  }
  return (segments) => renderArticleBody(segments, renderers);
}
