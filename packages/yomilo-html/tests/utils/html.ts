import type { Element, Root, RootContent } from "hast";

export function elements(node: Root | Element): Element[] {
  return node.children.flatMap((child: RootContent) =>
    child.type === "element" ? [child, ...elements(child)] : [],
  );
}

export function textOf(node: Root | RootContent): string {
  if (node.type === "text") return node.value;
  return "children" in node ? node.children.map(textOf).join("") : "";
}
