import type { CodeRole, CodeToken, Highlight } from "@yomilo/core";
import { createHighlighterCoreSync, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { CODE_LANGUAGES, type CodeLanguageDefinition } from "./languages.ts";

const MAX_LINE_LENGTH = 4000;

function recognizeCodeLanguage(name: string): CodeLanguageDefinition | null {
  const wanted = name.trim().toLowerCase();
  return (
    CODE_LANGUAGES.find((entry) => entry.name === wanted || entry.aliases.includes(wanted)) ?? null
  );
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
  if (
    starts("comment") ||
    starts("punctuation.definition.comment") ||
    starts("markup.quote") ||
    starts("punctuation.definition.quote")
  ) {
    return "comment";
  }
  if (
    starts("string") ||
    starts("punctuation.definition.string") ||
    starts("constant.character.escape") ||
    starts("markup.inline.raw") ||
    starts("markup.raw") ||
    starts("punctuation.definition.raw")
  ) {
    return "string";
  }
  if (
    starts("entity.name.function") ||
    starts("support.function") ||
    starts("variable.function") ||
    starts("meta.function-call.generic")
  ) {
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
    starts("entity.other.inherited-class") ||
    starts("entity.name.tag") ||
    starts("support.type") ||
    starts("support.class") ||
    starts("fenced_code.block.language")
  ) {
    return "type";
  }
  if (
    starts("constant.numeric") ||
    starts("constant.language") ||
    starts("constant.other") ||
    starts("variable.other.constant") ||
    starts("markup.bold") ||
    starts("markup.italic")
  ) {
    return "constant";
  }
  if (
    starts("variable.other.property") ||
    starts("variable.other.member") ||
    starts("support.variable.property") ||
    starts("entity.other.attribute-name") ||
    starts("markup.underline.link")
  ) {
    return "property";
  }
  if (starts("keyword.operator")) return "punctuation";
  if (
    starts("keyword") ||
    starts("storage") ||
    starts("markup.heading") ||
    starts("entity.name.section") ||
    starts("punctuation.definition.heading") ||
    starts("punctuation.definition.list")
  ) {
    return "keyword";
  }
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
    const result = grammar.tokenizeLine(line, stack);
    stack = result.ruleStack;
    for (const token of result.tokens) {
      const end = Math.min(token.endIndex, line.length);
      pushToken(tokens, base + token.startIndex, base + end, roleOf(token.scopes));
    }
    base += original.length;
  }
  return tokens;
}

export const highlight: Highlight = ({ language, value }) => {
  const definition = recognizeCodeLanguage(language);
  if (definition === null) return null;
  if (value.split("\n").some((line) => line.length > MAX_LINE_LENGTH)) return null;
  return tokenize(definition, value);
};
