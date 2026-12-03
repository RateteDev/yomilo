import type { Element } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { MOTION_ELEMENTS } from "./svg-motion.js";

const ANIMATABLE_ATTRIBUTES = new Set([
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stop-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
  "offset",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "d",
  "points",
  "transform",
  "visibility",
]);

export function assertEngineSvgPresentation(source: string): void {
  const tree = fromHtmlIsomorphic(source, { fragment: true });
  const roots = tree.children.filter((node) => node.type === "element");
  const root = roots[0];
  if (
    roots.length !== 1 ||
    root?.tagName !== "svg" ||
    !root.properties.viewBox ||
    root.properties.width !== undefined ||
    root.properties.height !== undefined
  ) {
    throw new Error(
      "SvgInvalidFrame: SVG needs one root with a viewBox and no fixed width or height.",
    );
  }
  const visit = (node: Element): void => {
    for (const name of Object.keys(node.properties)) {
      if (name === "className" || name === "style") {
        throw new Error(`SvgForbiddenContent: SVG presentation must not include ${name}.`);
      }
    }
    if (
      MOTION_ELEMENTS.has(node.tagName) &&
      node.tagName !== "animateTransform" &&
      node.tagName !== "animateMotion"
    ) {
      const target = node.properties.attributeName;
      if (typeof target !== "string" || !ANIMATABLE_ATTRIBUTES.has(target)) {
        throw new Error(
          "SvgForbiddenContent: SVG may animate only geometry, opacity, or transform.",
        );
      }
    }
    for (const child of node.children) if (child.type === "element") visit(child);
  };
  visit(root);
}
