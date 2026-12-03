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

export interface MediaAttributes {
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
    throw new Error(
      `<Image>/<Video> ratio must be written as <width>/<height>, e.g. ratio="16/9". Got "${ratio}". Validate the source before rendering it.`,
    );
  }
  const [width, height] = normalized.split(" / ");
  return { dataRatioWidth: width, dataRatioHeight: height };
}

function requireSrc(source: string | null, component: string): string {
  if (source === null || source === "") {
    throw new Error(
      `<${component}> requires a src attribute written as a string. Validate the source before rendering it.`,
    );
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

export interface BuildImageOptions {
  eager: boolean;
}

export function buildImage(attributes: MediaAttributes, options: BuildImageOptions): HastElement {
  const image: HastElement = {
    type: "element",
    tagName: "img",
    properties: {
      src: requireSrc(attributes.src, "Image"),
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
      src: requireSrc(attributes.src, "Video"),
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

export const MEDIA_MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

export function mediaExtensionOf(reference: string): string {
  const path = reference.split(/[?#]/)[0] ?? "";
  const dot = path.lastIndexOf(".");
  const slash = path.lastIndexOf("/");
  if (dot === -1 || dot < slash) {
    return "";
  }
  return path.slice(dot).toLowerCase();
}

export function mediaTypeOf(reference: string): string | null {
  return MEDIA_MIME_TYPES[mediaExtensionOf(reference)] ?? null;
}

export function isVideoReference(reference: string): boolean {
  return mediaTypeOf(reference)?.startsWith("video/") === true;
}
