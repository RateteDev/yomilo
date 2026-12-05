import { type DiagnosticBag, diagnostic } from "./diagnostic.ts";
import type { Source } from "./source.ts";
import {
  codePointLength,
  isAsciiAlphabetic,
  isAsciiPunctuation,
  isAsciiWhitespace,
  isWhitespace,
} from "./text.ts";

function unescapedClose(raw: string, from: number, delimiter: string): number | null {
  let index = from;
  while (index < raw.length) {
    const code = raw.charCodeAt(index);
    if (code === 92 && index + 1 < raw.length && isAsciiPunctuation(raw.charCodeAt(index + 1))) {
      index += 2;
    } else if (raw.charAt(index) === delimiter) {
      return index;
    } else {
      index += 1;
    }
  }
  return null;
}

function rejectedTokenEnd(raw: string, start: number): number | null {
  const remaining = raw.slice(start);
  if (remaining.startsWith("~~")) {
    let index = start + 2;
    while (index < raw.length) {
      if (
        raw.charCodeAt(index) === 92 &&
        index + 1 < raw.length &&
        isAsciiPunctuation(raw.charCodeAt(index + 1))
      ) {
        index += 2;
      } else if (raw.startsWith("~~", index)) {
        return index + 2;
      } else {
        index += codePointLength(raw, index);
      }
    }
    return null;
  }
  if (remaining.startsWith("<")) {
    const end = unescapedClose(raw, start + 1, ">");
    return end === null ? null : end + 1;
  }
  if (remaining.startsWith("![") || remaining.startsWith("[^")) {
    const close = unescapedClose(raw, start + 2, "]");
    if (close === null) return null;
    const next = raw.charAt(close + 1);
    if (next === "(") {
      const end = unescapedClose(raw, close + 2, ")");
      return end === null ? null : end + 1;
    }
    if (next === "[") {
      const end = unescapedClose(raw, close + 2, "]");
      return end === null ? null : end + 1;
    }
    return close + 1;
  }
  if (remaining.startsWith("::")) {
    const end = remaining.search(/[\r\n]/);
    return start + (end === -1 ? remaining.length : end);
  }
  let offset = 0;
  for (const character of remaining) {
    if (isWhitespace(character)) return start + offset;
    offset += character.length;
  }
  return start + remaining.length;
}

function unsupportedMessage(raw: string, index: number, insideLink: boolean): string | null {
  const next = raw.charCodeAt(index + 1);
  if (raw.startsWith("~~", index)) return "Strikethrough syntax is not supported";
  if (
    raw.charAt(index) === "<" &&
    index + 1 < raw.length &&
    (isAsciiAlphabetic(next) || next === 47 || next === 33 || next === 63 || next === 62)
  ) {
    return "HTML and JSX syntax is not supported";
  }
  if (raw.startsWith("![", index)) return "Markdown images are not supported";
  if (raw.startsWith("[^", index)) return "Footnote syntax is not supported";
  if (
    raw.startsWith("::", index) &&
    (index === 0 || isAsciiWhitespace(raw.charCodeAt(index - 1))) &&
    index + 2 < raw.length &&
    (isAsciiAlphabetic(raw.charCodeAt(index + 2)) || raw.charCodeAt(index + 2) === 58)
  ) {
    return "Directive syntax must be a standalone block";
  }
  if (
    !insideLink &&
    (raw.startsWith("http://", index) ||
      raw.startsWith("https://", index) ||
      raw.startsWith("www.", index))
  ) {
    return "Bare URLs are not supported";
  }
  return null;
}

export function textSyntax(
  source: Source,
  start: number,
  end: number,
  insideLink: boolean,
  diagnostics: DiagnosticBag,
): void {
  const raw = source.text.slice(start, end);
  let index = 0;
  while (index < raw.length) {
    const code = raw.charCodeAt(index);
    if (code === 92 && index + 1 < raw.length && isAsciiPunctuation(raw.charCodeAt(index + 1))) {
      index += 2;
      continue;
    }
    const message = unsupportedMessage(raw, index, insideLink);
    if (message !== null) {
      diagnostics.push(
        diagnostic(
          "unsupported",
          "unsupported-syntax",
          source.span(start + index, start + index + codePointLength(raw, index)),
          message,
        ),
      );
      const tokenEnd = rejectedTokenEnd(raw, index);
      if (tokenEnd === null) return;
      index = tokenEnd;
      continue;
    }
    if (code === 96 || raw.startsWith("**", index)) {
      diagnostics.push(
        diagnostic(
          "invalid-syntax",
          "invalid-inline-syntax",
          source.span(start + index, start + index + 1),
          "Unmatched inline formatting delimiter",
        ),
      );
      return;
    }
    if (code === 91) {
      const close = unescapedClose(raw, index + 1, "]");
      if (close !== null) {
        if (raw.charAt(close + 1) === "[") {
          diagnostics.push(
            diagnostic(
              "unsupported",
              "unsupported-syntax",
              source.span(start + index, start + close + 2),
              "Reference links are not supported",
            ),
          );
          const referenceEnd = unescapedClose(raw, close + 2, "]");
          if (referenceEnd === null) return;
          index = referenceEnd + 1;
          continue;
        }
        if (raw.charAt(close + 1) === "(") {
          diagnostics.push(
            diagnostic(
              "invalid-syntax",
              "invalid-inline-syntax",
              source.span(start + index, start + close + 2),
              "Invalid inline link syntax",
            ),
          );
          const destinationEnd = unescapedClose(raw, close + 2, ")");
          if (destinationEnd === null) return;
          index = destinationEnd + 1;
          continue;
        }
      }
    }
    index += codePointLength(raw, index);
  }
}
