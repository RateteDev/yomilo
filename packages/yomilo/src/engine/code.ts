import { createHighlighterCoreSync, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { CODE_LANGUAGES, type CodeLanguageDefinition, PLAIN_LANGUAGE_NAMES } from "./languages.ts";
import { asciiLowercase, trim, utf8Length } from "./text.ts";
import type {
  CodeBlock,
  CodeHighlighting,
  CodeLanguage,
  CodeRole,
  CodeToken,
  PlainCodeReason,
  PreparationError,
  RenderCodeBlock,
} from "./types.ts";

const MAX_LINE_LENGTH = 4000;

export class PreparationFailure extends Error {
  readonly error: PreparationError;

  constructor(error: PreparationError) {
    super(
      error.kind === "invalid-document"
        ? `Invalid structured document: ${error.value.message}`
        : `Selected code syntax ${JSON.stringify(error.value.syntaxName)} is missing from the embedded syntax set`,
    );
    this.name = "PreparationFailure";
    this.error = error;
  }
}

export function codeLanguages(): readonly CodeLanguageDefinition[] {
  return CODE_LANGUAGES;
}

export function recognizeCodeLanguage(name: string): CodeLanguage | null {
  const wanted = asciiLowercase(trim(name));
  for (const entry of CODE_LANGUAGES) {
    if (entry.name === wanted || entry.aliases.some((alias) => alias === wanted)) {
      return entry.language;
    }
  }
  return null;
}

let highlighter: HighlighterCore | undefined;

function sharedHighlighter(): HighlighterCore {
  highlighter ??= createHighlighterCoreSync({
    themes: [],
    langs: CODE_LANGUAGES.map((definition) => definition.grammar),
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

function grammarName(definition: CodeLanguageDefinition): string {
  const primary = definition.grammar[definition.grammar.length - 1];
  return primary === undefined ? definition.name : primary.name;
}

function startsWithScope(scope: string, prefix: string): boolean {
  return scope === prefix || scope.startsWith(`${prefix}.`);
}

function scopeRole(scope: string): CodeRole | null {
  const starts = (prefix: string) => startsWithScope(scope, prefix);
  if (starts("comment") || starts("punctuation.definition.comment")) return "comment";
  if (
    starts("string") ||
    starts("punctuation.definition.string") ||
    starts("constant.character.escape")
  ) {
    return "string";
  }
  if (starts("entity.name.function") || starts("support.function") || starts("variable.function")) {
    return "function";
  }
  if (
    starts("support.type.property-name") ||
    starts("punctuation.support.type.property-name") ||
    scope === "entity.name.tag.yaml"
  ) {
    return "property";
  }
  if (
    starts("entity.name.type") ||
    starts("entity.name.class") ||
    starts("entity.name.struct") ||
    starts("entity.name.enum") ||
    starts("entity.name.trait") ||
    starts("entity.name.union") ||
    starts("support.type") ||
    starts("support.class")
  ) {
    return "type";
  }
  if (
    starts("variable.other.property") ||
    starts("variable.other.member") ||
    starts("support.variable.property") ||
    starts("entity.other.attribute-name")
  ) {
    return "property";
  }
  if (starts("keyword.operator")) return "punctuation";
  if (starts("keyword") || starts("storage")) return "keyword";
  if (starts("variable")) return "variable";
  if (starts("punctuation")) return "punctuation";
  return null;
}

function roleOf(scopes: readonly string[]): CodeRole | null {
  let role: CodeRole | null = null;
  for (let index = scopes.length - 1; index >= 0; index -= 1) {
    role = scopeRole(scopes[index] as string);
    if (role !== null) break;
  }
  if (
    role === "string" &&
    scopes.some(
      (scope) =>
        startsWithScope(scope, "meta.mapping.key") ||
        startsWithScope(scope, "meta.object-literal.key"),
    )
  ) {
    return "property";
  }
  return role;
}

function pushToken(tokens: CodeToken[], start: number, end: number, role: CodeRole | null): void {
  if (start === end || role === null) return;
  const previous = tokens[tokens.length - 1];
  if (previous !== undefined && previous.end === start && previous.role === role) {
    previous.end = end;
  } else {
    tokens.push({ start, end, role });
  }
}

function linesWithEndings(source: string): string[] {
  const lines: string[] = [];
  let start = 0;
  while (start < source.length) {
    const newline = source.indexOf("\n", start);
    const end = newline === -1 ? source.length : newline + 1;
    lines.push(source.slice(start, end));
    start = end;
  }
  return lines;
}

function tokenize(definition: CodeLanguageDefinition, source: string): CodeToken[] {
  const grammar = sharedHighlighter().getLanguage(grammarName(definition));
  const tokens: CodeToken[] = [];
  let stack: ReturnType<typeof grammar.tokenizeLine>["ruleStack"] | null = null;
  let base = 0;
  for (const original of linesWithEndings(source)) {
    const line = original.endsWith("\n") ? original.slice(0, -1) : original;
    if (line.length > MAX_LINE_LENGTH) {
      throw new Error(`A line exceeds the ${MAX_LINE_LENGTH} character limit for highlighting`);
    }
    const result = grammar.tokenizeLine(line, stack);
    stack = result.ruleStack;
    let measuredIndex = 0;
    let measuredBytes = 0;
    const byteAt = (index: number): number => {
      measuredBytes += utf8Length(line.slice(measuredIndex, index));
      measuredIndex = index;
      return base + measuredBytes;
    };
    for (const token of result.tokens) {
      const start = byteAt(token.startIndex);
      const end = byteAt(Math.min(token.endIndex, line.length));
      pushToken(tokens, start, end, roleOf(token.scopes));
    }
    base += utf8Length(original);
  }
  return tokens;
}

function plain(reason: PlainCodeReason): CodeHighlighting {
  return { kind: "plain", value: { reason } };
}

export function prepareCode(code: CodeBlock): RenderCodeBlock {
  const name = trim(code.language);
  let highlighting: CodeHighlighting;
  if (name === "") {
    highlighting = plain({ kind: "no-language" });
  } else if (PLAIN_LANGUAGE_NAMES.includes(asciiLowercase(name))) {
    highlighting = plain({ kind: "explicit-plain" });
  } else {
    const language = recognizeCodeLanguage(name);
    if (language === null) {
      highlighting = plain({ kind: "unknown-language" });
    } else {
      const definition = CODE_LANGUAGES.find(
        (entry) => entry.language === language,
      ) as CodeLanguageDefinition;
      if (!sharedHighlighter().getLoadedLanguages().includes(grammarName(definition))) {
        throw new PreparationFailure({
          kind: "missing-syntax",
          value: { syntaxName: grammarName(definition) },
        });
      }
      try {
        highlighting = {
          kind: "highlighted",
          value: { language, tokens: tokenize(definition, code.value) },
        };
      } catch (error) {
        highlighting = plain({
          kind: "tokenization-failed",
          value: { message: error instanceof Error ? error.message : String(error) },
        });
      }
    }
  }
  return { id: code.id, sourceLanguage: code.language, value: code.value, highlighting };
}
