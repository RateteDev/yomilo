import { type Diagnostic, diagnostic } from "./diagnostic.ts";
import type { SourceSpan } from "./source.ts";
import {
  asciiLowercase,
  isAsciiAlphabetic,
  isAsciiAlphanumeric,
  isControl,
  isWhitespace,
} from "./text.ts";

const UNSAFE_REFERENCE = "Reference must use a safe, unambiguous URI scheme";

function unsafeReference(span: SourceSpan): Diagnostic {
  return diagnostic("semantic", "unsafe-reference", span, UNSAFE_REFERENCE);
}

function referenceProblem(value: string, schemes: readonly string[], absolute: boolean): boolean {
  if (value === "" || value.startsWith("//")) return true;
  for (const character of value) {
    if (isControl(character) || isWhitespace(character) || character === "\\") return true;
  }
  const separator = value.search(/[/?#]/);
  const boundary = separator === -1 ? value.length : separator;
  const colon = value.indexOf(":");
  if (colon !== -1 && colon < boundary) {
    const scheme = value.slice(0, colon);
    if (!isAsciiAlphabetic(scheme.charCodeAt(0))) return true;
    for (let index = 0; index < scheme.length; index += 1) {
      const code = scheme.charCodeAt(index);
      if (!isAsciiAlphanumeric(code) && code !== 43 && code !== 45 && code !== 46) return true;
    }
    const lowered = asciiLowercase(scheme);
    if (lowered === "http" || lowered === "https") {
      const rest = value.slice(colon + 1);
      if (!rest.startsWith("//")) return true;
      const authority = rest.slice(2);
      const end = authority.search(/[/?#]/);
      if ((end === -1 ? authority : authority.slice(0, end)) === "") return true;
    } else if (!(!absolute && schemes.includes(lowered) && colon + 1 < value.length)) {
      return true;
    }
  } else if (absolute) {
    return true;
  }
  return false;
}

export function checkReferenceValue(
  value: string,
  span: SourceSpan,
  schemes: readonly string[],
  absolute: boolean,
): Diagnostic | null {
  return referenceProblem(value, schemes, absolute) ? unsafeReference(span) : null;
}

export function checkReference(value: string, absolute: boolean): string | null {
  return referenceProblem(value, [], absolute) ? UNSAFE_REFERENCE : null;
}
