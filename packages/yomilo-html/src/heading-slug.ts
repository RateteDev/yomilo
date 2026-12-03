import type { Element, Node as HastNode, Text } from "hast";

export function extractHeadingText(node: HastNode): string {
  if (node.type === "text") {
    return (node as Text).value;
  }
  if ("children" in node && Array.isArray((node as Element).children)) {
    return (node as Element).children.map(extractHeadingText).join("");
  }
  return "";
}
