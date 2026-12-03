/// <reference path="./hast-raw.d.ts" />
import type { Frontmatter, RenderBlockNode, RenderSegment } from "@yomilo/core";
import type { Element, ElementContent, Root } from "hast";
import { toHtml } from "hast-util-to-html";
import { rehypeArticleStructure } from "./article-structure.js";
import { extractHeadingText } from "./heading-slug.js";
import { phraseWrap } from "./phrase-wrap.js";
import {
  codeBlock,
  type DirectiveHtml,
  type DirectiveHtmlRenderers,
  element,
  inlineNodes,
  text,
  unreachable,
} from "./render-parts.js";
import type { Heading } from "./types.js";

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

function buildArticleTree(
  segments: RenderSegment[],
  directives: DirectiveHtmlRenderers,
): ArticleTree {
  const headings: Heading[] = [];
  const seenSections = new Set<string>();
  let title = "";
  let seenTitle = false;
  const sequences = new Map<string, number>();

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
            throw new Error("Only h3 headings can fold");
          }
          const depth = level === "h2" ? 2 : 3;
          const heading = element(
            level,
            {
              id,
              ...(depth === 3 && fold !== "none" ? { dataCollapse: fold } : {}),
            },
            inlineNodes(content),
          );
          headings.push({ depth, slug: id, text: extractHeadingText(heading) });
          if (depth === 2) phraseWrapText(heading.children);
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
          const render = directives[node.value.name];
          if (render === undefined) {
            throw new Error(`No HTML renderer is given for the directive "${node.value.name}"`);
          }
          const content = node.value.content;
          const rendered = render(node.value, {
            children: content.kind === "blocks" ? blocks(content.value) : [],
            sequence: (name) => {
              const count = sequences.get(name) ?? 0;
              sequences.set(name, count + 1);
              return count;
            },
          });
          const [first] = rendered;
          if (first?.type !== "element") {
            throw new Error(`The HTML renderer of "${node.value.name}" must start with an element`);
          }
          first.properties = { ...first.properties, id: node.value.id };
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
          return [element("p", { dataRejected: "" }, [text(segment.content.value.source)])];
        default:
          return unreachable(segment.content);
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
          segment.content.kind === "frontmatter" ? [segment.content.value] : [],
        )[0] ?? null,
    };
  };
}
