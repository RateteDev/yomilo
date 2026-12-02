import type { ValidatedSvg } from "@yomilo/wasm";
import type { Element } from "hast";
import { assertEngineSvgPresentation } from "../engine-svg-presentation.js";
import { escapeHtml } from "../html-escape.js";
import {
  booleanAttribute,
  type DirectiveHtml,
  element,
  inlineText,
  stringAttribute,
} from "../render-parts.js";
import { MOTION_ELEMENTS } from "../svg-motion.js";

interface Svg {
  readonly body: ValidatedSvg;
  readonly alt: string | null;
  readonly caption: string | null;
  readonly zoom: boolean;
}

function svgFigure(svg: Svg): Element {
  assertEngineSvgPresentation(svg.body.source);
  const motion = svg.body.elementNames.some((name) => MOTION_ELEMENTS.has(name));
  // エンジンが処理済みの内部idと参照を保持する。SVGを再接頭辞化しない。
  const source = svg.alt
    ? svg.body.source.replace(
        /<svg(?=[\s>])/,
        `<svg role="img" aria-label="${escapeHtml(svg.alt)}"`,
      )
    : svg.body.source;
  const stage = element("div", { className: ["svg-figure-stage"] }, [
    { type: "raw", value: source },
  ]);
  return element(
    "figure",
    {
      className: ["media", "svg-figure"],
      ...(motion ? { dataMotion: "" } : {}),
      ...(svg.zoom ? { dataZoom: "" } : {}),
    },
    [
      stage,
      ...(svg.caption
        ? [element("figcaption", { className: ["media-caption"] }, [inlineText(svg.caption)])]
        : []),
    ],
  );
}

export const svgHtml: DirectiveHtml = (directive) => {
  const content = directive.content;
  if (content.kind !== "svg") throw new Error(`Directive "${directive.name}" does not hold SVG`);
  return [
    svgFigure({
      body: content.value,
      alt: stringAttribute(directive, "alt"),
      caption: stringAttribute(directive, "caption"),
      zoom: booleanAttribute(directive, "zoom"),
    }),
  ];
};
