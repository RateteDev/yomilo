import type { Nodes, Root } from "mdast";
import { gfmFromMarkdown } from "mdast-util-gfm";

type Container =
  | { type: "quote" }
  | { type: "item"; column: number; lineStart: number; contentStart: number }
  | { type: "footnote" };

interface Chain {
  container: Container;
  parent: Chain | null;
}

interface Entry {
  node: Nodes;
  chain: Chain | null;
}

const LEADING = new Set([
  "heading",
  "thematicBreak",
  "definition",
  "footnoteDefinition",
  "list",
  "listItem",
  "table",
  "tableRow",
]);

function lineStartOf(text: string, offset: number): number {
  let index = offset;
  while (index > 0) {
    const code = text.charCodeAt(index - 1);
    if (code === 10 || code === 13) break;
    index -= 1;
  }
  return index;
}

function containers(chain: Chain | null): Container[] {
  const result: Container[] = [];
  for (let link = chain; link !== null; link = link.parent) result.unshift(link.container);
  return result;
}

interface Consumed {
  position: number;
  straddle: boolean;
}

function advance(code: number, column: number): number {
  return code === 9 ? column + (4 - (column % 4)) : column + 1;
}

function columnOf(text: string, lineStart: number, offset: number): number {
  let column = 0;
  for (let index = lineStart; index < offset; index += 1) {
    column = advance(text.charCodeAt(index), column);
  }
  return column;
}

function consume(text: string, lineStart: number, chain: Chain | null): Consumed {
  let position = lineStart;
  let column = 0;
  let straddle = false;
  for (const container of containers(chain)) {
    straddle = false;
    if (container.type === "quote") {
      let spaces = 0;
      while (spaces < 3 && text.charCodeAt(position) === 32) {
        position += 1;
        column += 1;
        spaces += 1;
      }
      if (text.charCodeAt(position) !== 62) return { position, straddle };
      position += 1;
      column += 1;
      const next = text.charCodeAt(position);
      if (next === 32) {
        position += 1;
        column += 1;
      } else if (next === 9) straddle = true;
    } else if (container.type === "item" && container.lineStart === lineStart) {
      if (container.contentStart > position) {
        column = container.column;
        position = container.contentStart;
      }
    } else {
      const target = container.type === "item" ? container.column : column + 4;
      while (column < target) {
        const code = text.charCodeAt(position);
        if (code === 32) {
          position += 1;
          column += 1;
        } else if (code === 9) {
          if (advance(code, column) <= target) {
            column = advance(code, column);
            position += 1;
          } else {
            straddle = true;
            break;
          }
        } else break;
      }
    }
    if (straddle) break;
  }
  return { position, straddle };
}

function quoteDepth(chain: Chain | null): number {
  let depth = 0;
  for (let link = chain; link !== null; link = link.parent) {
    if (link.container.type === "quote") depth += 1;
  }
  return depth;
}

function stripQuotePrefix(text: string, from: number, depth: number): number {
  let position = from;
  for (let level = 0; level < depth; level += 1) {
    while (text.charCodeAt(position) === 32) position += 1;
    if (text.charCodeAt(position) !== 62) return -1;
    position += 1;
    if (text.charCodeAt(position) === 32) position += 1;
  }
  return position;
}

function blankRun(text: string, from: number, depth: number): number | null {
  let end: number | null = null;
  let position = from;
  for (;;) {
    const first = text.charCodeAt(position);
    if (first !== 10 && first !== 13) break;
    const lineStart = position + (first === 13 && text.charCodeAt(position + 1) === 10 ? 2 : 1);
    let lineEnd = lineStart;
    while (lineEnd < text.length) {
      const code = text.charCodeAt(lineEnd);
      if (code === 10 || code === 13) break;
      lineEnd += 1;
    }
    if (lineStart === lineEnd && lineEnd === text.length) break;
    const content = stripQuotePrefix(text, lineStart, depth);
    if (content === -1) break;
    let blank = true;
    for (let index = content; index < lineEnd; index += 1) {
      const code = text.charCodeAt(index);
      if (code !== 32 && code !== 9) {
        blank = false;
        break;
      }
    }
    if (!blank) break;
    end = lineEnd;
    position = lineEnd;
  }
  return end;
}

function countLineEndings(text: string, from: number, to: number): number {
  let count = 0;
  for (let index = from; index < to; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 13 && text.charCodeAt(index + 1) === 10) index += 1;
    if (code === 10 || code === 13) count += 1;
  }
  return count;
}

function shiftPositions(root: Root, shift: number): void {
  if (shift === 0) return;
  const pending: Nodes[] = [...root.children];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const position = node.position;
    if (position?.start.offset !== undefined && position.end.offset !== undefined) {
      position.start.offset += shift;
      position.end.offset += shift;
    }
    if ("children" in node) pending.push(...(node.children as Nodes[]));
  }
}

function contentStartOf(text: string, node: Nodes, start: number): number {
  if (node.type !== "listItem") return start;
  const first = node.children[0]?.position?.start.offset;
  const marker = start;
  const lineEnd = (() => {
    let index = marker;
    while (index < text.length && text.charCodeAt(index) !== 10 && text.charCodeAt(index) !== 13) {
      index += 1;
    }
    return index;
  })();
  if (first !== undefined && first <= lineEnd) return first;
  let markerEnd = marker;
  while (
    markerEnd < lineEnd &&
    text.charCodeAt(markerEnd) !== 32 &&
    text.charCodeAt(markerEnd) !== 9
  ) {
    markerEnd += 1;
  }
  return Math.min(markerEnd + 1, lineEnd);
}

const ESCAPABLE = /[!-/:-@[-`{-~]/;

function skipLeadingEscape(text: string, node: Nodes): void {
  const position = node.position;
  if (node.type !== "text" || position?.start.offset === undefined) return;
  const start = position.start.offset;
  if (text.charCodeAt(start) === 92 && ESCAPABLE.test(text.charAt(start + 1))) {
    if (node.value.startsWith(text.charAt(start + 1))) position.start.offset = start + 1;
  }
}

function lineStartsWithin(text: string, from: number, to: number): number[] {
  const starts: number[] = [];
  for (let index = from; index < to; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 13 && text.charCodeAt(index + 1) === 10) index += 1;
    if (code === 10 || code === 13) starts.push(index + 1);
  }
  return starts;
}

function keepStraddledTabs(text: string, node: Nodes, chain: Chain | null): void {
  const position = node.position;
  if (node.type !== "text" || chain === null || position === undefined) return;
  const from = position.start.offset;
  const to = position.end.offset;
  if (from === undefined || to === undefined) return;
  const straddled = (lineStart: number): boolean => {
    const consumed = consume(text, lineStart, chain);
    return (
      consumed.straddle &&
      text.charCodeAt(consumed.position) === 9 &&
      !/[\s]/.test(text.charAt(consumed.position + 1)) &&
      consumed.position + 1 < text.length
    );
  };
  const starts = lineStartsWithin(text, from, to);
  const lines = node.value.split("\n");
  if (starts.length !== lines.length - 1) return;
  const first = lineStartOf(text, from);
  const firstMark = straddled(first) && consume(text, first, chain).position + 1 === from;
  const marks = [firstMark, ...starts.map(straddled)];
  if (!marks.some(Boolean)) return;
  if (marks[0]) position.start.offset = from - 1;
  node.value = lines.map((line, index) => (marks[index] ? `\t${line}` : line)).join("\n");
}

function trimEmptyFenceAfterList(text: string, root: Root): void {
  root.children.forEach((node, index) => {
    const previous = root.children[index - 1];
    const end = node.position?.end;
    if (node.type !== "code" || previous?.type !== "list" || end?.offset === undefined) return;
    if (end.offset !== text.length || node.value !== "") return;
    const start = node.position?.start.offset ?? end.offset;
    const raw = text.slice(start, end.offset);
    const match = /(\r\n|\r|\n)$/.exec(raw);
    if (match !== null && raw.slice(0, -match[0].length).search(/[\r\n]/) === -1) {
      end.offset -= match[0].length;
    }
  });
}

export function adjustPositions(text: string, root: Root, extendContainers: boolean): void {
  shiftPositions(root, text.charCodeAt(0) === 0xfeff ? 1 : 0);
  if (extendContainers) trimEmptyFenceAfterList(text, root);
  const pending: Entry[] = [...root.children].reverse().map((node) => ({ node, chain: null }));
  for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
    const { node, chain } = entry;
    const position = node.position;
    let next = chain;
    if (position?.start.offset !== undefined && position.end.offset !== undefined) {
      skipLeadingEscape(text, node);
      keepStraddledTabs(text, node, chain);
      if (LEADING.has(node.type)) {
        const start = position.start.offset;
        const lineStart = lineStartOf(text, start);
        const floor = consume(text, lineStart, chain).position;
        if (floor < start && /^[ \t]*$/.test(text.slice(floor, start))) {
          position.start.offset = floor;
        }
      }
      if (node.type === "listItem") {
        const lineStart = lineStartOf(text, position.start.offset);
        const contentStart = contentStartOf(text, node, position.start.offset);
        next = {
          container: {
            type: "item",
            column: columnOf(text, lineStart, contentStart),
            lineStart,
            contentStart,
          },
          parent: chain,
        };
      } else if (node.type === "blockquote") {
        next = { container: { type: "quote" }, parent: chain };
      } else if (node.type === "footnoteDefinition") {
        next = { container: { type: "footnote" }, parent: chain };
      }
      if (
        extendContainers &&
        (node.type === "list" || node.type === "listItem" || node.type === "footnoteDefinition")
      ) {
        const original = position.end.offset;
        const run = blankRun(text, original, quoteDepth(chain));
        if (run !== null) {
          position.end.offset = run;
          if (node.type === "listItem" && countLineEndings(text, original, run) >= 2) {
            node.spread = true;
          }
        }
      }
    }
    if ("children" in node) {
      const children = node.children as Nodes[];
      for (let index = children.length - 1; index >= 0; index -= 1) {
        pending.push({ node: children[index] as Nodes, chain: next });
      }
    }
  }
}

type Transform = (tree: Root) => Root | undefined | undefined;
type Parent = Extract<Nodes, { children: unknown[] }>;

function position(start: number, end: number): NonNullable<Nodes["position"]> {
  return { start: { line: 0, column: 0, offset: start }, end: { line: 0, column: 0, offset: end } };
}

function locatePieces(search: string, original: Nodes, pieces: Nodes[]): void {
  const from = original.position?.start.offset;
  const to = original.position?.end.offset;
  if (from === undefined || to === undefined) return;
  let cursor = from;
  let textStart = from;
  const pending: Nodes[] = [];
  const finish = (end: number) => {
    for (const piece of pending) piece.position = position(textStart, end);
    pending.length = 0;
  };
  for (const piece of pieces) {
    if (piece.type !== "link") {
      pending.push(piece);
      continue;
    }
    const label = (piece.children[0] as { value: string }).value;
    const index = search.indexOf(label, cursor);
    if (index === -1 || index + label.length > to) {
      for (const each of pieces) each.position = position(from, to);
      for (const each of pieces) {
        if (each.type === "link")
          for (const child of each.children) child.position = position(from, to);
      }
      return;
    }
    finish(index);
    piece.position = position(index, index + label.length);
    for (const child of piece.children) child.position = position(index, index + label.length);
    cursor = index + label.length;
    textStart = cursor;
  }
  finish(to);
}

function repairPieces(search: string, parent: Parent, before: readonly Nodes[]): void {
  const after = parent.children as Nodes[];
  let index = 0;
  for (const original of before) {
    if (after[index] === original) {
      index += 1;
      continue;
    }
    const pieces: Nodes[] = [];
    while (index < after.length && (after[index] as Nodes).position === undefined) {
      pieces.push(after[index] as Nodes);
      index += 1;
    }
    locatePieces(search, original, pieces);
  }
}

function withPositionedAutolinks(search: string, transform: Transform): Transform {
  return (root) => {
    const snapshots: [Parent, Nodes[]][] = [];
    const pending: Nodes[] = [root];
    for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
      if (!("children" in node) || node.type === "link" || node.type === "linkReference") continue;
      snapshots.push([node as Parent, [...(node.children as Nodes[])]]);
      pending.push(...(node.children as Nodes[]));
    }
    const result = transform(root);
    for (const [parent, before] of snapshots) repairPieces(search, parent, before);
    return result;
  };
}

export function gfmExtensions(search: string) {
  return gfmFromMarkdown().map((extension) => {
    const transforms = extension.transforms;
    if (transforms === undefined || transforms === null) return extension;
    return {
      ...extension,
      transforms: transforms.map((transform) =>
        withPositionedAutolinks(search, transform as Transform),
      ),
    };
  });
}
