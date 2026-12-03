import type { Element, Node as HastNode, Text } from "hast";

/** 見出し配下の全テキストを、描画経路に依存しない形で連結する。 */
export function extractHeadingText(node: HastNode): string {
  if (node.type === "text") {
    return (node as Text).value;
  }
  if ("children" in node && Array.isArray((node as Element).children)) {
    return (node as Element).children.map(extractHeadingText).join("");
  }
  return "";
}
