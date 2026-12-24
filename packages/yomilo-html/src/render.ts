/// <reference path="./hast-raw.d.ts" />
import type { Frontmatter, RenderBlockNode, RenderSegment } from "@yomilo/core";
import type { Element, ElementContent, Root } from "hast";
import { toHtml } from "hast-util-to-html";
import { rehypeArticleStructure } from "./article-structure.ts";
import { extractHeadingText } from "./heading-slug.ts";
import { phraseWrap } from "./phrase-wrap.ts";
import {
  codeBlock,
  type DirectiveHtml,
  type DirectiveHtmlRenderers,
  element,
  inlineNodes,
  text,
  unreachable,
} from "./render-parts.ts";
import type { Heading } from "./types.ts";

export interface RenderedArticle {
  readonly html: string;
  readonly title: string;
  readonly headings: Heading[];
  readonly frontmatter: Frontmatter | null;
}

interface ArticleTree {
  root: Root;
  title: string;
  headings: Heading[];
}

function phraseWrapText(nodes: ElementContent[]): ElementContent[] {
  for (const node of nodes) {
    if (node.type === "text") node.value = phraseWrap(node.value);
    else if (node.type === "element" && node.tagName !== "code") phraseWrapText(node.children);
  }
  return nodes;
}

function taskItem(checked: boolean, children: ElementContent[]): Element {
  const box = element("input", { type: "checkbox", checked, disabled: true });
  const [first] = children;
  const label = first?.type === "element" && first.tagName === "p" ? first.children : children;
  label.unshift(box, text(" "));
  return element("li", { className: ["task-item"] }, children);
}

function buildArticleTree(
  segments: RenderSegment[],
  directives: DirectiveHtmlRenderers,
): ArticleTree {
  const headings: Heading[] = [];
  const seenSections = new Set<string>();
  let title = "";
  let seenTitle = false;
  const sequences = new Map<string, number>();

  const blocks = (nodes: RenderBlockNode[], tightItem = false): ElementContent[] =>
    nodes.flatMap((node) => {
      switch (node.type) {
        case "heading": {
          const { id, level } = node;
          const heading = element(level, id === null ? {} : { id }, inlineNodes(node.children));
          if (id === null) return [heading];
          if (seenSections.has(id)) throw new Error(`Repeated section reference: ${id}`);
          seenSections.add(id);
          const depth = level === "h2" ? 2 : 3;
          headings.push({ depth, slug: id, text: extractHeadingText(heading) });
          if (depth === 2) phraseWrapText(heading.children);
          return [heading];
        }
        case "paragraph":
          return tightItem
            ? inlineNodes(node.children)
            : [element("p", {}, inlineNodes(node.children))];
        case "list": {
          const tight = !node.spread && node.items.every((item) => !item.spread);
          return [
            element(
              node.ordered ? "ol" : "ul",
              node.ordered && node.start !== 1 ? { start: node.start } : {},
              node.items.map((item) => {
                const children = blocks(item.blocks, tight);
                return item.checked === null
                  ? element("li", {}, children)
                  : taskItem(item.checked, children);
              }),
            ),
          ];
        }
        case "quote":
          return [element("blockquote", {}, blocks(node.blocks))];
        case "thematic-break":
          return [element("hr")];
        case "code":
          return [codeBlock(node)];
        case "table": {
          const table = node;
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
                  inlineNodes(cell.children),
                ),
              ),
            );
          return [
            element("div", { className: ["table-wrap"], id: table.id }, [
              element("table", {}, [
                element("thead", {}, [row(table.header.cells, "th")]),
                element(
                  "tbody",
                  {},
                  table.rows.map((item) => row(item.cells, "td")),
                ),
              ]),
            ]),
          ];
        }
        case "directive": {
          const render = directives[node.name];
          if (render === undefined) {
            throw new Error(`No HTML renderer is given for the directive "${node.name}"`);
          }
          const content = node.content;
          const rendered = render(node, {
            children: content.type === "markdown" ? blocks(content.blocks) : [],
            sequence: (name) => {
              const count = sequences.get(name) ?? 0;
              sequences.set(name, count + 1);
              return count;
            },
          });
          const [first] = rendered;
          if (first?.type !== "element") {
            throw new Error(`The HTML renderer of "${node.name}" must start with an element`);
          }
          first.properties = { ...first.properties, id: node.id };
          return rendered;
        }
        default:
          return unreachable(node);
      }
    });

  const root: Root = {
    type: "root",
    children: segments.flatMap((segment): ElementContent[] => {
      switch (segment.type) {
        case "frontmatter":
          return [];
        case "block":
          if (!seenTitle && segment.node.type === "heading" && segment.node.level === "h1") {
            seenTitle = true;
            title = extractHeadingText(element("h1", {}, inlineNodes(segment.node.children)));
            return [];
          }
          return blocks([segment.node]);
        case "rejected":
          return [element("p", { dataRejected: "" }, [text(segment.source)])];
        default:
          return unreachable(segment);
      }
    }),
  };
  rehypeArticleStructure()(root);
  return { root, title, headings };
}

export function createHtmlRenderer<N extends string>(
  yomilo: { readonly directiveNames: readonly N[] },
  directives: { readonly [K in N]: DirectiveHtml },
): (segments: RenderSegment[]) => RenderedArticle {
  const renderers: DirectiveHtmlRenderers = directives;
  for (const name of yomilo.directiveNames) {
    if (renderers[name] === undefined) {
      throw new Error(`No HTML renderer is given for the directive "${name}"`);
    }
  }
  return (segments) => {
    const { root, title, headings } = buildArticleTree(segments, renderers);
    return {
      html: toHtml(root, { allowDangerousHtml: true }),
      title,
      headings,
      frontmatter:
        segments.flatMap((segment) =>
          segment.type === "frontmatter" ? [{ format: segment.format, value: segment.value }] : [],
        )[0] ?? null,
    };
  };
}
