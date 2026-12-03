import { animationAttributeName } from "./attributes.ts";
import { animation } from "./policy.ts";
import { attribute, parseXml, type XmlAttribute, XmlError } from "./xml.ts";

export interface SvgFix {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly unsafe: boolean;
}

export interface PresentationProblem {
  readonly start: number;
  readonly end: number;
  readonly message: string;
  readonly fix: SvgFix | null;
}

const ANIMATED: ReadonlySet<string> = new Set([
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

const NUMBER = /^\d+(?:\.\d+)?$/;

function removal(text: string, candidate: XmlAttribute): SvgFix {
  let start = candidate.start;
  while (start > 0 && /\s/.test(text.charAt(start - 1))) start -= 1;
  return { start, end: candidate.end, text: "", unsafe: true };
}

export function presentationProblems(text: string): PresentationProblem[] {
  let document: ReturnType<typeof parseXml>;
  try {
    document = parseXml(text);
  } catch (error) {
    if (error instanceof XmlError) return [];
    throw error;
  }
  const { root } = document;
  const problems: PresentationProblem[] = [];
  const width = attribute(root, "width");
  const height = attribute(root, "height");
  if (attribute(root, "viewBox") === undefined) {
    const derived =
      width !== undefined &&
      height !== undefined &&
      NUMBER.test(width.value) &&
      NUMBER.test(height.value);
    problems.push({
      start: root.start,
      end: root.end,
      message: "SVG needs a viewBox on its root",
      fix: derived
        ? {
            start: width.start,
            end: width.end,
            text: `viewBox="0 0 ${width.value} ${height.value}"`,
            unsafe: true,
          }
        : null,
    });
    if (derived) {
      problems.push({
        start: height.start,
        end: height.end,
        message: "SVG must not fix its height; it scales with the page",
        fix: removal(text, height),
      });
    }
  } else {
    for (const fixed of [width, height]) {
      if (fixed === undefined) continue;
      problems.push({
        start: fixed.start,
        end: fixed.end,
        message: `SVG must not fix its ${fixed.name}; it scales with the page`,
        fix: removal(text, fixed),
      });
    }
  }
  for (const node of document.elements) {
    for (const candidate of node.attributes) {
      if (
        candidate.namespace === null &&
        (candidate.name === "class" || candidate.name === "style")
      ) {
        problems.push({
          start: candidate.start,
          end: candidate.end,
          message: `SVG must not use ${candidate.name}; colours and sizes come from the theme`,
          fix: removal(text, candidate),
        });
      }
    }
    if (animation(node.name) && node.name !== "animateTransform" && node.name !== "animateMotion") {
      const target = animationAttributeName(node);
      if (target === null || !ANIMATED.has(target)) {
        problems.push({
          start: node.start,
          end: node.end,
          message: "SVG may animate only geometry, opacity, or transform",
          fix: null,
        });
      }
    }
  }
  return problems;
}
