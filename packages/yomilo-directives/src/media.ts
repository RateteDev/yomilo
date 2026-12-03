import { checkReference } from "@yomilo/core";
import { asciiLowercase, trim } from "./text.ts";

export type MediaKind = "image" | "video";

export type MediaDelivery =
  | { readonly kind: "reference"; readonly value: { readonly reference: string } }
  | {
      readonly kind: "embedded";
      readonly value: { readonly mediaType: string; readonly bytes: string };
    };

export interface FetchedMedia {
  readonly url: string;
  readonly mediaType: string;
  readonly bytes: string;
}

const MEDIA_TYPES: Readonly<Record<string, string>> = {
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

export function mediaTypeOf(reference: string): string | null {
  const path = reference.split(/[?#]/)[0] ?? "";
  const dot = path.lastIndexOf(".");
  if (dot === -1 || dot < path.lastIndexOf("/")) return null;
  return MEDIA_TYPES[path.slice(dot).toLowerCase()] ?? null;
}

export interface MediaDimensions {
  readonly width: number;
  readonly height: number;
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const BASE64_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MEDIA_SUBTYPE = /^[A-Za-z0-9!#$%&'*+\-.^_`|~]+$/;
const MEDIA_TYPE_CHARACTERS = /^[\t\x20-\x7e]*$/;

function canonicalBase64(bytes: string): boolean {
  if (!BASE64.test(bytes)) return false;
  const padding = bytes.endsWith("==") ? 2 : bytes.endsWith("=") ? 1 : 0;
  if (padding === 0) return true;
  const last = BASE64_DIGITS.indexOf(bytes.charAt(bytes.length - padding - 1));
  return (last & (padding === 2 ? 0b1111 : 0b11)) === 0;
}

export function checkSafeReference(value: string, absolute: boolean): void {
  const message = checkReference(value, absolute);
  if (message !== null) {
    throw new Error(`Unsafe delivery or metadata reference ${JSON.stringify(value)}: ${message}`);
  }
}

export function checkMediaDelivery(delivery: MediaDelivery, kind: MediaKind): void {
  if (delivery.kind === "reference") {
    checkSafeReference(delivery.value.reference, false);
    return;
  }
  const mediaType = delivery.value.mediaType;
  const essence = trim(mediaType.split(";")[0] ?? "");
  const slash = essence.indexOf("/");
  if (slash === -1) throw new Error(`Invalid media type ${JSON.stringify(mediaType)}`);
  const major = essence.slice(0, slash);
  const minor = essence.slice(slash + 1);
  if (
    asciiLowercase(major) !== kind ||
    !MEDIA_SUBTYPE.test(minor) ||
    !MEDIA_TYPE_CHARACTERS.test(mediaType)
  ) {
    throw new Error(`Expected an ${kind} MIME type, got ${JSON.stringify(mediaType)}`);
  }
  if (!canonicalBase64(delivery.value.bytes)) {
    throw new Error("Embedded media bytes must be canonical base64");
  }
}

export function acceptMediaDelivery(delivery: MediaDelivery, kind: MediaKind): MediaDelivery {
  checkMediaDelivery(delivery, kind);
  return delivery;
}
