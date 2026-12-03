import type { Nodes, Root } from "mdast";
import { gfmFromMarkdown } from "mdast-util-gfm";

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
