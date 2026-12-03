import { readFileSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import type { Element as HastElement, Root as HastRoot } from "hast";
import { isVideoReference, mediaTypeOf } from "./media.js";

export type MediaMode = "inline" | "link";

export interface MediaBytes {
  bytes: Uint8Array;
  contentType: string | null;
}

export type FetchMedia = (url: string) => Promise<MediaBytes>;
export type MeasureMedia = (url: string) => Promise<number | null>;

export interface MediaResolveOptions {
  mode: MediaMode;
  baseDir: string;
  warn: (message: string) => void;
  fetchMedia?: FetchMedia;
  measureMedia?: MeasureMedia;
}

async function request(url: string, method: "GET" | "HEAD"): Promise<Response> {
  try {
    return await fetch(url, { method });
  } catch (cause) {
    throw new Error(`Failed to reach media "${url}": ${String(cause)}`);
  }
}

export const defaultFetchMedia: FetchMedia = async (url) => {
  const response = await request(url, "GET");
  if (!response.ok) {
    throw new Error(`Failed to fetch media "${url}": HTTP ${response.status}`);
  }
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get("content-type"),
  };
};

export const defaultMeasureMedia: MeasureMedia = async (url) => {
  const response = await request(url, "HEAD");
  if (!response.ok) {
    return null;
  }
  const length = response.headers.get("content-length");
  if (length === null) {
    return null;
  }
  const parsed = Number(length);
  return Number.isFinite(parsed) ? parsed : null;
};

function isRemote(reference: string): boolean {
  return reference.startsWith("http://") || reference.startsWith("https://");
}

function isEmbedded(reference: string): boolean {
  return reference.startsWith("data:");
}

interface MediaReference {
  element: HastElement;
  source: string;
}

function isMediaFigure(element: HastElement): boolean {
  const classes = element.properties.className ?? element.properties.class;
  const names = Array.isArray(classes)
    ? classes
    : typeof classes === "string"
      ? classes.split(/\s+/)
      : [];
  return element.tagName === "figure" && names.includes("media");
}

const CARD_CLASSES = ["tweet-card", "url-card"];

function isCard(element: HastElement): boolean {
  const names = element.properties?.className;
  return Array.isArray(names) && CARD_CLASSES.some((name) => names.includes(name));
}

function collectReferences(tree: HastRoot): MediaReference[] {
  const found: MediaReference[] = [];
  const visit = (node: { children?: unknown[] }, insideFigure: boolean, insideCard: boolean) => {
    for (const child of node.children ?? []) {
      const element = child as HastElement;
      if (element.type !== "element") {
        continue;
      }
      const isMedia = element.tagName === "img" || element.tagName === "video";
      if ((insideFigure || insideCard) && isMedia) {
        const source = element.properties?.src;
        if (
          typeof source === "string" &&
          !isEmbedded(source) &&
          (insideFigure || isRemote(source))
        ) {
          found.push({ element, source });
        }
      }
      visit(
        element as { children?: unknown[] },
        insideFigure || isMediaFigure(element),
        insideCard || isCard(element),
      );
    }
  };
  visit(tree as unknown as { children?: unknown[] }, false, false);
  return found;
}

function localPathOf(reference: string, baseDir: string): string {
  return isAbsolute(reference) ? reference : resolve(baseDir, reference);
}

function readLocalSize(reference: MediaReference, baseDir: string): number {
  try {
    return statSync(localPathOf(reference.source, baseDir)).size;
  } catch (cause) {
    throw new Error(`Failed to read media "${reference.source}": ${String(cause)}`);
  }
}

function readLocalBytes(reference: MediaReference, baseDir: string): Uint8Array {
  try {
    return new Uint8Array(readFileSync(localPathOf(reference.source, baseDir)));
  } catch (cause) {
    throw new Error(`Failed to read media "${reference.source}": ${String(cause)}`);
  }
}

function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)}MB`;
}

function encodedSize(bytes: number): number {
  return Math.ceil(bytes / 3) * 4;
}

async function warnAboutVideos(
  references: MediaReference[],
  options: MediaResolveOptions,
): Promise<void> {
  const videos = references.filter((reference) => isVideoReference(reference.source));
  if (videos.length === 0) {
    return;
  }

  const measure = options.measureMedia ?? defaultMeasureMedia;
  let known = 0;
  let unknown = 0;
  for (const video of videos) {
    const size = isRemote(video.source)
      ? await measure(video.source)
      : readLocalSize(video, options.baseDir);
    if (size === null) {
      unknown += 1;
      continue;
    }
    known += size;
  }

  const unknownNote = unknown === 0 ? "" : `, plus ${unknown} whose size the server did not give`;
  options.warn(
    `Embedding ${videos.length} video(s): ${megabytes(known)} of source, about ${megabytes(encodedSize(known))} once base64-encoded${unknownNote}.`,
  );
}

async function embed(reference: MediaReference, options: MediaResolveOptions): Promise<void> {
  const fetchBytes = options.fetchMedia ?? defaultFetchMedia;
  const { bytes, contentType } = isRemote(reference.source)
    ? await fetchBytes(reference.source)
    : {
        bytes: readLocalBytes(reference, options.baseDir),
        contentType: null,
      };

  const mediaType = contentType ?? mediaTypeOf(reference.source);
  if (mediaType === null) {
    throw new Error(
      `Cannot embed "${reference.source}": neither the response nor the file extension says what it is.`,
    );
  }

  const base64 = Buffer.from(bytes).toString("base64");
  reference.element.properties = {
    ...reference.element.properties,
    src: `data:${mediaType};base64,${base64}`,
  };
}

export async function resolveMedia(tree: HastRoot, options: MediaResolveOptions): Promise<void> {
  const references = collectReferences(tree);
  if (references.length === 0) {
    return;
  }

  if (options.mode === "link") {
    const local = references.filter((reference) => !isRemote(reference.source));
    if (local.length > 0) {
      const listed = local.map((reference) => reference.source).join(", ");
      throw new Error(
        `--media link keeps references as written, and these cannot be reached from anywhere but this machine: ${listed}. Use --media inline, or move the files to a URL.`,
      );
    }
    return;
  }

  await warnAboutVideos(references, options);
  for (const reference of references) {
    await embed(reference, options);
  }
}
