import { checkReference } from "@yomilo/core";
import { fail, field, integer, record, tagged, text } from "./shape.ts";
import { asciiLowercase, debugString, trim } from "./text.ts";

export type MediaKind = "image" | "video";

export type MediaDelivery =
  | { readonly kind: "reference"; readonly value: { readonly reference: string } }
  | {
      readonly kind: "embedded";
      readonly value: { readonly mediaType: string; readonly bytes: string };
    };

export interface MediaDimensions {
  readonly width: number;
  readonly height: number;
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const BASE64_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MEDIA_SUBTYPE = /^[A-Za-z0-9!#$%&'*+\-.^_`|~]+$/;
const MEDIA_TYPE_CHARACTERS = /^[\t\x20-\x7e]*$/;
const MAX_U32 = 4294967295;

function canonicalBase64(bytes: string): boolean {
  if (!BASE64.test(bytes)) return false;
  const padding = bytes.endsWith("==") ? 2 : bytes.endsWith("=") ? 1 : 0;
  if (padding === 0) return true;
  const last = BASE64_DIGITS.indexOf(bytes.charAt(bytes.length - padding - 1));
  return (last & (padding === 2 ? 0b1111 : 0b11)) === 0;
}

export function parseMediaDelivery(value: unknown, path: string): MediaDelivery {
  const { name, fields } = tagged(value, path, "kind", ["reference", "embedded"], false);
  const contentPath = `${path}.value`;
  const content = field(fields, "value", path, (inner, innerPath) =>
    record(inner, innerPath, [], false),
  );
  if (name === "reference") {
    return {
      kind: "reference",
      value: { reference: field(content, "reference", contentPath, text) },
    };
  }
  const mediaType = field(content, "mediaType", contentPath, text);
  const bytes = field(content, "bytes", contentPath, text);
  if (!canonicalBase64(bytes)) return fail(`${contentPath}.bytes`, "canonical base64");
  return { kind: "embedded", value: { mediaType, bytes } };
}

export function parseDimensions(value: unknown, path: string): MediaDimensions {
  const fields = record(value, path, ["width", "height"], true);
  const size = (item: unknown, itemPath: string) => integer(item, itemPath, 0, MAX_U32);
  return {
    width: field(fields, "width", path, size),
    height: field(fields, "height", path, size),
  };
}

export function checkSafeReference(value: string, absolute: boolean): void {
  const message = checkReference(value, absolute);
  if (message !== null) {
    throw new Error(`Unsafe delivery or metadata reference ${debugString(value)}: ${message}`);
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
  if (slash === -1) throw new Error(`Invalid media type ${debugString(mediaType)}`);
  const major = essence.slice(0, slash);
  const minor = essence.slice(slash + 1);
  if (
    asciiLowercase(major) !== kind ||
    !MEDIA_SUBTYPE.test(minor) ||
    !MEDIA_TYPE_CHARACTERS.test(mediaType)
  ) {
    throw new Error(`Expected an ${kind} MIME type, got ${debugString(mediaType)}`);
  }
}

export function acceptMediaDelivery(value: unknown, kind: MediaKind): MediaDelivery {
  const delivery = parseMediaDelivery(value, "media delivery");
  checkMediaDelivery(delivery, kind);
  return delivery;
}
