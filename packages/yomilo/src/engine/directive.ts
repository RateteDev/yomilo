import {
  type Attributes,
  booleanValue,
  checkNames,
  requiredValue,
  stringValue,
  valueSpan,
} from "./attributes.ts";
import { type DiagnosticBag, diagnostic, Failure, related } from "./diagnostic.ts";
import { DIRECTIVE_CONTEXT, parse, tree } from "./markdown.ts";
import type { RawDirective } from "./scan.ts";
import type { Source } from "./source.ts";
import { isAsciiDigit, isControl, normalizeLineEndings, trim } from "./text.ts";
import type {
  AttributeKind,
  AttributeValue,
  BlockNode,
  CodeEntry,
  DirectiveAttribute,
  DirectiveContent,
  DirectiveSyntax,
  Ratio,
  SourceSpan,
  Syntax,
} from "./types.ts";
import { checkReferenceValue } from "./validate.ts";

function invalidRatio(attributes: Attributes, name: string, header: SourceSpan): Failure {
  return new Failure(
    diagnostic(
      "semantic",
      "invalid-attribute-value",
      valueSpan(attributes, name, header),
      "Ratio must contain two positive integers separated by '/'",
    ),
  );
}

function ratio(attributes: Attributes, name: string, header: SourceSpan): Ratio | null {
  const value = stringValue(attributes, name);
  if (value === null) return null;
  const separator = value.indexOf("/");
  if (separator === -1) throw invalidRatio(attributes, name, header);
  const widthText = value.slice(0, separator);
  const heightText = value.slice(separator + 1);
  const digits = (text: string) =>
    [...text].every((character) => isAsciiDigit(character.charCodeAt(0)));
  if (!digits(widthText) || !digits(heightText)) throw invalidRatio(attributes, name, header);
  const parseU32 = (text: string): number => {
    if (text === "") throw invalidRatio(attributes, name, header);
    const number = Number(text);
    if (number > 4294967295) throw invalidRatio(attributes, name, header);
    return number;
  };
  const width = parseU32(widthText);
  const height = parseU32(heightText);
  if (width === 0 || height === 0) throw invalidRatio(attributes, name, header);
  let a = width;
  let b = height;
  while (b !== 0) [a, b] = [b, a % b];
  return { width: width / a, height: height / a };
}

function optionalReference(
  attributes: Attributes,
  name: string,
  header: SourceSpan,
  absolute: boolean,
): string | null {
  const value = stringValue(attributes, name);
  if (value === null) return null;
  const problem = checkReferenceValue(value, valueSpan(attributes, name, header), false, absolute);
  if (problem !== null) throw new Failure(problem);
  return value;
}

function attributeValue(
  attributes: Attributes,
  name: string,
  kind: AttributeKind,
  required: boolean,
  header: SourceSpan,
): AttributeValue | null {
  if (kind === "boolean") return { kind: "boolean", value: booleanValue(attributes, name) };
  if (required && !attributes.has(name)) requiredValue(attributes, name, header);
  switch (kind) {
    case "string": {
      const value = stringValue(attributes, name);
      return value === null ? null : { kind: "string", value };
    }
    case "ratio": {
      const value = ratio(attributes, name, header);
      return value === null ? null : { kind: "ratio", value };
    }
    case "reference": {
      const value = optionalReference(attributes, name, header, false);
      return value === null ? null : { kind: "string", value };
    }
    case "url": {
      const value = optionalReference(attributes, name, header, true);
      return value === null ? null : { kind: "string", value };
    }
  }
}

function groupEntry(
  source: Source,
  node: ReturnType<typeof tree>["nodes"][number],
  mapper: ReturnType<typeof tree>["mapper"],
  labels: Map<string, SourceSpan>,
): CodeEntry {
  const span = mapper.span(node);
  if (node.type !== "code") {
    throw new Failure(
      diagnostic(
        "semantic",
        "invalid-code-entries",
        span,
        "Code entries may contain only fenced code blocks",
      ),
    );
  }
  const trimmed = node.meta === null || node.meta === undefined ? "" : trim(node.meta);
  if (trimmed === "") {
    throw new Failure(
      diagnostic(
        "semantic",
        "missing-code-entry-label",
        span,
        "Every code entry requires a non-empty label",
      ),
    );
  }
  const label = trimmed;
  if ([...label].some(isControl)) {
    throw new Failure(
      diagnostic(
        "semantic",
        "invalid-code-entries",
        span,
        "Code entry labels cannot contain control characters",
      ),
    );
  }
  const previous = labels.get(label);
  if (previous !== undefined) {
    throw new Failure(
      related(
        diagnostic(
          "semantic",
          "duplicate-code-entry-label",
          span,
          "Code entry labels must be unique",
        ),
        previous,
        "First label",
      ),
    );
  }
  labels.set(label, span);
  const entry: CodeEntry = { label, code: mapper.code(node, true, 0) };
  return source.locate(entry, span);
}

function content(
  source: Source,
  raw: RawDirective,
  declaration: DirectiveSyntax,
  diagnostics: DiagnosticBag,
): DirectiveContent {
  const body = raw.body as { start: number; end: number };
  switch (declaration.content) {
    case "none":
      return { kind: "none" };
    case "markdown":
      return {
        kind: "blocks",
        value: parse(source, body.start, body.end, DIRECTIVE_CONTEXT, diagnostics).blocks,
      };
    case "text": {
      let start = body.start;
      let end = body.end;
      while (start < end && "\r\n".includes(source.text.charAt(start))) start += 1;
      while (end > start && "\r\n".includes(source.text.charAt(end - 1))) end -= 1;
      return {
        kind: "text",
        value: normalizeLineEndings(source.text.slice(start, end)),
        span: source.span(start, end),
      };
    }
    case "code-entries": {
      const { nodes, mapper } = tree(source, body.start, body.end, false);
      if (nodes.length === 0) {
        throw new Failure(
          diagnostic(
            "semantic",
            "invalid-code-entries",
            raw.header,
            "This directive requires at least one code block",
          ),
        );
      }
      const entries: CodeEntry[] = [];
      const labels = new Map<string, SourceSpan>();
      for (const node of nodes) {
        const entry = diagnostics.capture(() => groupEntry(source, node, mapper, labels));
        if (entry !== null) entries.push(entry.value);
      }
      return { kind: "code-entries", value: entries };
    }
  }
}

export function structureDirective(
  source: Source,
  raw: RawDirective,
  syntax: Syntax,
  diagnostics: DiagnosticBag,
): BlockNode | null {
  const declaration = syntax.directives[raw.index] as DirectiveSyntax;
  const attributes = raw.attributes;
  const header = raw.header;
  checkNames(
    attributes,
    declaration.attributes.map((attribute) => attribute.name),
    diagnostics,
  );
  const values: DirectiveAttribute[] = [];
  let complete = true;
  for (const attribute of declaration.attributes) {
    const name = attribute.name;
    const parsed = diagnostics.capture(() =>
      attributeValue(attributes, name, attribute.type, attribute.required, header),
    );
    if (parsed === null) complete = false;
    else if (parsed.value !== null) {
      values.push({ name, value: parsed.value, span: valueSpan(attributes, name, header) });
    }
  }
  const parsedContent = diagnostics.capture(() => content(source, raw, declaration, diagnostics));
  if (parsedContent === null || !complete) return null;
  const block: BlockNode = {
    kind: "directive",
    value: { name: declaration.name, id: "", attributes: values, content: parsedContent.value },
  };
  return source.locate(block, raw.span);
}
