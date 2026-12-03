import type { Fix } from "./types.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function chooseFixes<T>(items: readonly T[], fixOf: (item: T) => Fix): T[] {
  const sorted = [...items].sort(
    (a, b) => fixOf(a).span.start.byteOffset - fixOf(b).span.start.byteOffset,
  );
  const chosen: T[] = [];
  for (const item of sorted) {
    const previous = chosen[chosen.length - 1];
    const start = fixOf(item).span.start.byteOffset;
    if (
      previous === undefined ||
      (start >= fixOf(previous).span.end.byteOffset &&
        start !== fixOf(previous).span.start.byteOffset)
    ) {
      chosen.push(item);
    }
  }
  return chosen;
}

export function applyFixes(source: string, fixes: readonly Fix[]): string {
  const bytes = encoder.encode(source);
  const parts: Uint8Array[] = [];
  let cursor = 0;
  for (const fix of fixes) {
    parts.push(bytes.slice(cursor, fix.span.start.byteOffset), encoder.encode(fix.text));
    cursor = fix.span.end.byteOffset;
  }
  parts.push(bytes.slice(cursor));
  return parts.map((part) => decoder.decode(part)).join("");
}
