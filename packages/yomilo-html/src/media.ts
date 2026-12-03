import type { Element as HastElement, ElementContent as HastElementContent } from "hast";

export const EAGER_IMAGE_COUNT = 1;

const RATIO_PATTERN = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/;

export function normalizeRatio(value: string): string | null {
  const match = RATIO_PATTERN.exec(value.trim());
  if (!match) {
    return null;
  }
  return `${match[1]} / ${match[2]}`;
}

interface MediaAttributes {
  src: string | null;
  alt: string | null;
  ratio: string | null;
  caption: string | null;
  loop: boolean;
  zoom: boolean;
}

function ratioAttributes(ratio: string | null): HastElement["properties"] {
  if (ratio === null) {
    return {};
  }
  const normalized = normalizeRatio(ratio);
  if (normalized === null) {
    throw new Error(`A media ratio must be written as <width>/<height>, got "${ratio}"`);
  }
  const [width, height] = normalized.split(" / ");
  return { dataRatioWidth: width, dataRatioHeight: height };
}

function requireSrc(source: string | null, kind: string): string {
  if (source === null || source === "") {
    throw new Error(`The ${kind} directive requires a src`);
  }
  return source;
}

function buildFigure(media: HastElement, caption: string | null, zoom = false): HastElement {
  const children: HastElementContent[] = [media];
  if (caption !== null && caption !== "") {
    children.push({
      type: "element",
      tagName: "figcaption",
      properties: { class: "media-caption" },
      children: [{ type: "text", value: caption }],
    });
  }
  return {
    type: "element",
    tagName: "figure",
    properties: { class: "media", ...(zoom ? { dataZoom: "" } : {}) },
    children,
  };
}

interface BuildImageOptions {
  eager: boolean;
}

export function buildImage(attributes: MediaAttributes, options: BuildImageOptions): HastElement {
  const image: HastElement = {
    type: "element",
    tagName: "img",
    properties: {
      src: requireSrc(attributes.src, "image"),
      alt: attributes.alt ?? "",
      ...ratioAttributes(attributes.ratio),
      decoding: "async",
      loading: options.eager ? "eager" : "lazy",
    },
    children: [],
  };
  return buildFigure(image, attributes.caption, attributes.zoom);
}

export function buildVideo(attributes: MediaAttributes): HastElement {
  const video: HastElement = {
    type: "element",
    tagName: "video",
    properties: {
      src: requireSrc(attributes.src, "video"),
      ...ratioAttributes(attributes.ratio),
      controls: true,
      preload: "metadata",
      playsInline: true,
      loop: attributes.loop,
    },
    children: [],
  };
  return buildFigure(video, attributes.caption);
}
