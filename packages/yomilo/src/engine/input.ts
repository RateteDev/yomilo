import { simpleError, YomiloError } from "./error.ts";
import { pascalCase, utf8Length } from "./text.ts";
import type { Cursor, InputState, Segment, Syntax } from "./types.ts";

type JsonNode =
  | { type: "null"; start: number; end: number }
  | { type: "bool"; value: boolean; start: number; end: number }
  | { type: "int"; value: number; text: string; start: number; end: number }
  | { type: "float"; text: string; start: number; end: number }
  | { type: "string"; value: string; start: number; end: number }
  | { type: "array"; start: number; items: JsonNode[]; end: number }
  | { type: "object"; start: number; entries: JsonEntry[]; end: number };

interface JsonEntry {
  key: string;
  keyEnd: number;
  value: JsonNode;
}

type Schema =
  | { t: "struct"; name: string; deny: boolean; fields: Field[] }
  | { t: "seq"; item: Schema }
  | { t: "map"; value: Schema }
  | { t: "opt"; inner: Schema }
  | { t: "unit-enum"; variants: readonly string[] }
  | { t: "adjacent"; name: string; variants: [string, Schema | null][] }
  | { t: "ratio" }
  | { t: "usize" | "u32" | "string" | "bool" };

interface Field {
  key: string;
  schema: Schema;
}

class Invalid extends Error {
  readonly index: number | null;

  constructor(message: string, index: number | null) {
    super(message);
    this.index = index;
  }
}

class Parser {
  private index = 0;
  private depth = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  parse(): JsonNode {
    return this.value();
  }

  private value(): JsonNode {
    const start = this.index;
    const character = this.text.charAt(this.index);
    if (character === "{") return this.object();
    if (character === "[") return this.array();
    if (character === '"') {
      const value = this.string();
      return { type: "string", value, start, end: this.index };
    }
    if (this.text.startsWith("null", this.index)) {
      this.index += 4;
      return { type: "null", start, end: this.index };
    }
    if (this.text.startsWith("true", this.index)) {
      this.index += 4;
      return { type: "bool", value: true, start, end: this.index };
    }
    if (this.text.startsWith("false", this.index)) {
      this.index += 5;
      return { type: "bool", value: false, start, end: this.index };
    }
    const match = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.index));
    const token = (match as RegExpExecArray)[0];
    this.index += token.length;
    if (/^-?\d+$/.test(token)) {
      return { type: "int", value: Number(token), text: token, start, end: this.index };
    }
    return { type: "float", text: token, start, end: this.index };
  }

  private string(): string {
    const start = this.index;
    this.index += 1;
    while (this.text.charAt(this.index) !== '"') {
      this.index += this.text.charAt(this.index) === "\\" ? 2 : 1;
    }
    this.index += 1;
    return JSON.parse(this.text.slice(start, this.index)) as string;
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth >= 128) throw new Invalid("recursion limit exceeded", this.index + 1);
  }

  private array(): JsonNode {
    const start = this.index;
    this.enter();
    this.index += 1;
    const items: JsonNode[] = [];
    while (this.text.charAt(this.index) !== "]") {
      if (this.text.charAt(this.index) === ",") this.index += 1;
      items.push(this.value());
    }
    this.index += 1;
    this.depth -= 1;
    return { type: "array", start, items, end: this.index };
  }

  private object(): JsonNode {
    const start = this.index;
    this.enter();
    this.index += 1;
    const entries: JsonEntry[] = [];
    while (this.text.charAt(this.index) !== "}") {
      if (this.text.charAt(this.index) === ",") this.index += 1;
      const key = this.string();
      const keyEnd = this.index;
      this.index += 1;
      entries.push({ key, keyEnd, value: this.value() });
    }
    this.index += 1;
    this.depth -= 1;
    return { type: "object", start, entries, end: this.index };
  }
}

const unit = (...variants: string[]): Schema => ({ t: "unit-enum", variants });
const record = (name: string, fields: [string, Schema][], deny = false): Schema => ({
  t: "struct",
  name,
  deny,
  fields: fields.map(([key, schema]) => ({ key, schema })),
});
const usize: Schema = { t: "usize" };
const text: Schema = { t: "string" };
const flag: Schema = { t: "bool" };
const seq = (item: Schema): Schema => ({ t: "seq", item });
const opt = (inner: Schema): Schema => ({ t: "opt", inner });

const POINT = record("SourcePoint", [
  ["byteOffset", usize],
  ["line", usize],
  ["column", usize],
]);
const SPAN = record("SourceSpan", [
  ["start", POINT],
  ["end", POINT],
]);

const ID_COUNTERS = record(
  "IdCounters",
  [
    ["section", usize],
    ["parent", opt(usize)],
    ["child", usize],
    ["code", usize],
    ["table", usize],
    ["directives", { t: "map", value: usize }],
  ],
  true,
);

const CURSOR = opt(
  record(
    "Cursor",
    [
      ["offset", usize],
      ["nextIndex", usize],
      ["ids", ID_COUNTERS],
    ],
    true,
  ),
);

const SYNTAX = record(
  "Syntax",
  [
    [
      "directives",
      seq(
        record(
          "DirectiveSyntax",
          [
            ["name", text],
            ["content", unit("none", "markdown", "text", "code-entries")],
            [
              "attributes",
              seq(
                record(
                  "AttributeSyntax",
                  [
                    ["name", text],
                    ["type", unit("string", "boolean", "ratio", "reference", "url")],
                    ["required", flag],
                  ],
                  true,
                ),
              ),
            ],
          ],
          true,
        ),
      ),
    ],
  ],
  true,
);

const DIAGNOSTIC_CODES = [
  "unclosed-directive",
  "unexpected-directive-close",
  "unknown-directive",
  "directive-form",
  "directive-placement",
  "nested-directive",
  "attribute-syntax",
  "duplicate-attribute",
  "unknown-attribute",
  "attribute-type",
  "missing-attribute",
  "invalid-attribute-value",
  "unsupported-node",
  "unsupported-syntax",
  "invalid-inline-syntax",
  "unclosed-code-fence",
  "invalid-code-fence",
  "missing-code-language",
  "unexpected-code-metadata",
  "invalid-code-entries",
  "missing-code-entry-label",
  "duplicate-code-entry-label",
  "invalid-list-number",
  "invalid-table",
  "unsafe-reference",
  "non-canonical-source",
  "parser-failure",
  "missing-position",
  "round-trip-mismatch",
  "resource-limit",
  "invalid-syntax-declaration",
  "plugin",
];

const DIAGNOSTIC = record("Diagnostic", [
  ["class", unit("invalid-syntax", "unsupported", "semantic", "non-canonical")],
  ["code", unit(...DIAGNOSTIC_CODES)],
  ["message", text],
  ["span", SPAN],
  [
    "related",
    seq(
      record("RelatedLocation", [
        ["message", text],
        ["span", SPAN],
      ]),
    ),
  ],
]);

const INLINE: Schema = { t: "adjacent", name: "InlineNode", variants: [] };
INLINE.variants.push(
  ["text", text],
  ["emphasis", seq(INLINE)],
  ["strong", seq(INLINE)],
  ["code", text],
  [
    "link",
    record("Link", [
      ["content", seq(INLINE)],
      ["href", text],
    ]),
  ],
);

const CODE_BLOCK = record("CodeBlock", [
  ["id", text],
  ["language", text],
  ["value", text],
]);

const TABLE_ROW = record("TableRow", [
  ["cells", seq(record("TableCell", [["content", seq(INLINE)]]))],
]);

const BLOCK: Schema = { t: "adjacent", name: "BlockNode", variants: [] };
const DIRECTIVE_CONTENT: Schema = {
  t: "adjacent",
  name: "DirectiveContent",
  variants: [
    ["none", null],
    ["blocks", seq(BLOCK)],
    ["text", text],
    [
      "code-entries",
      seq(
        record("CodeEntry", [
          ["label", text],
          ["code", CODE_BLOCK],
        ]),
      ),
    ],
  ],
};
BLOCK.variants.push(
  [
    "heading",
    record("Heading", [
      ["level", unit("h1", "h2", "h3")],
      ["fold", unit("none", "initially-closed", "initially-open")],
      ["content", seq(INLINE)],
      ["id", opt(text)],
    ]),
  ],
  ["paragraph", record("Paragraph", [["content", seq(INLINE)]])],
  [
    "list",
    record("List", [
      ["kind", unit("unordered", "ordered")],
      ["spread", flag],
      [
        "items",
        seq(
          record("ListItem", [
            ["spread", flag],
            ["blocks", seq(BLOCK)],
          ]),
        ),
      ],
    ]),
  ],
  ["quote", record("Quote", [["blocks", seq(BLOCK)]])],
  ["code", CODE_BLOCK],
  [
    "table",
    record("Table", [
      ["id", text],
      ["align", seq(unit("unspecified", "left", "center", "right"))],
      ["header", TABLE_ROW],
      ["rows", seq(TABLE_ROW)],
    ]),
  ],
  ["thematic-break", null],
  [
    "directive",
    record("Directive", [
      ["name", text],
      ["id", text],
      [
        "attributes",
        seq(
          record("DirectiveAttribute", [
            ["name", text],
            [
              "value",
              {
                t: "adjacent",
                name: "AttributeValue",
                variants: [
                  ["string", text],
                  ["boolean", flag],
                  ["ratio", { t: "ratio" }],
                ],
              },
            ],
            ["span", SPAN],
          ]),
        ),
      ],
      ["content", DIRECTIVE_CONTENT],
    ]),
  ],
);

const SEGMENT = record(
  "Segment",
  [
    ["index", usize],
    [
      "content",
      {
        t: "adjacent",
        name: "SegmentContent",
        variants: [
          [
            "frontmatter",
            record("Frontmatter", [
              ["format", unit("yaml", "toml")],
              ["value", text],
            ]),
          ],
          ["block", BLOCK],
          [
            "rejected",
            record(
              "RejectedSegment",
              [
                ["source", text],
                ["diagnostics", seq(DIAGNOSTIC)],
              ],
              true,
            ),
          ],
        ],
      },
    ],
    ["span", SPAN],
  ],
  true,
);

const MAX_SAFE_INTEGER = 2 ** 53 - 1;

function describe(node: JsonNode): string {
  switch (node.type) {
    case "null":
      return "null";
    case "bool":
      return `boolean \`${node.value}\``;
    case "int":
      return `integer \`${node.text}\``;
    case "float":
      return `floating point \`${node.text}\``;
    case "string":
      return `string ${JSON.stringify(node.value)}`;
    case "array":
      return "sequence";
    case "object":
      return "map";
  }
}

function afterOpening(node: JsonNode): number {
  return node.type === "array" || node.type === "object" ? node.start + 1 : node.end;
}

function names(values: readonly string[]): string {
  if (values.length === 1) return `\`${values[0]}\``;
  if (values.length === 2) return `\`${values[0]}\` or \`${values[1]}\``;
  return `one of ${values.map((value) => `\`${value}\``).join(", ")}`;
}

function unknownVariant(name: string, variants: readonly string[]): string {
  return `unknown variant \`${name}\`, expected ${names(variants)}`;
}

function unknownField(name: string, fields: readonly string[]): string {
  return fields.length === 0
    ? `unknown field \`${name}\`, there are no fields`
    : `unknown field \`${name}\`, expected ${names(fields)}`;
}

function invalidType(node: JsonNode, expected: string): Invalid {
  return new Invalid(`invalid type: ${describe(node)}, expected ${expected}`, afterOpening(node));
}

function decodeNumber(node: JsonNode, label: string, limit: number): number {
  if (node.type !== "int" && node.type !== "float") throw invalidType(node, label);
  if (node.type === "float") throw invalidType(node, label);
  if (node.value < 0) {
    throw new Invalid(`invalid value: integer \`${node.text}\`, expected ${label}`, node.end);
  }
  if (node.value > limit) {
    throw new Invalid(`invalid value: integer \`${node.text}\`, expected ${label}`, node.end);
  }
  return node.value;
}

function decodeObject(
  node: JsonNode,
  schema: Extract<Schema, { t: "struct" }>,
  force: number | null,
): Record<string, unknown> {
  if (node.type === "array" && node.items.length < schema.fields.length) {
    const count = schema.fields.length;
    throw new Invalid(
      `invalid length ${node.items.length}, expected struct ${schema.name} with ${count} element${count === 1 ? "" : "s"}`,
      node.end,
    );
  }
  if (node.type !== "object") throw invalidType(node, `struct ${schema.name}`);
  const seen = new Map<string, unknown>();
  for (const entry of node.entries) {
    const field = schema.fields.find((candidate) => candidate.key === entry.key);
    if (field === undefined) {
      if (schema.deny) {
        throw new Invalid(
          unknownField(
            entry.key,
            schema.fields.map((candidate) => candidate.key),
          ),
          entry.keyEnd,
        );
      }
      continue;
    }
    if (seen.has(entry.key)) {
      throw new Invalid(`duplicate field \`${entry.key}\``, entry.keyEnd);
    }
    seen.set(entry.key, decode(entry.value, field.schema, force));
  }
  const result: Record<string, unknown> = {};
  for (const field of schema.fields) {
    if (seen.has(field.key)) result[field.key] = seen.get(field.key);
    else if (field.schema.t === "opt") result[field.key] = null;
    else throw new Invalid(`missing field \`${field.key}\``, node.end);
  }
  return result;
}

function decodeAdjacent(
  node: JsonNode,
  schema: Extract<Schema, { t: "adjacent" }>,
  force: number | null,
): unknown {
  if (node.type !== "object") throw invalidType(node, `adjacently tagged enum ${schema.name}`);
  let tag: string | null = null;
  let content: JsonNode | null = null;
  let result: Record<string, unknown> | null = null;
  const variantNames = schema.variants.map(([name]) => name);
  const finish = (
    variant: Schema | null,
    name: string,
    value: JsonNode,
    position: number | null,
  ) => {
    if (variant === null) {
      if (value.type !== "null") {
        throw invalidType(value, `unit variant ${schema.name}::${pascalCase(name)}`);
      }
      return { kind: name };
    }
    try {
      return { kind: name, value: decode(value, variant, position) };
    } catch (error) {
      if (error instanceof Invalid && error.index === null) {
        throw new Invalid(error.message, position ?? node.end);
      }
      if (error instanceof Invalid && position !== null) throw new Invalid(error.message, position);
      throw error;
    }
  };
  for (const entry of node.entries) {
    if (entry.key === "kind") {
      if (tag !== null) throw new Invalid("duplicate field `kind`", entry.keyEnd);
      if (entry.value.type !== "string") throw invalidType(entry.value, "variant identifier");
      const name = entry.value.value;
      if (!variantNames.includes(name)) {
        throw new Invalid(unknownVariant(name, variantNames), entry.value.end);
      }
      tag = name;
      if (content !== null) {
        const variant = (
          schema.variants.find(([candidate]) => candidate === name) as [string, Schema | null]
        )[1];
        result = finish(variant, name, content, node.end);
      }
    } else if (entry.key === "value") {
      if (content !== null) throw new Invalid("duplicate field `value`", entry.keyEnd);
      content = entry.value;
      if (tag !== null) {
        const variant = (
          schema.variants.find(([candidate]) => candidate === tag) as [string, Schema | null]
        )[1];
        result = finish(variant, tag, entry.value, force);
      }
    }
  }
  if (tag === null) throw new Invalid("missing field `kind`", node.end);
  if (result !== null) return result;
  const variant = (
    schema.variants.find(([candidate]) => candidate === tag) as [string, Schema | null]
  )[1];
  if (variant === null) return { kind: tag };
  throw new Invalid("missing field `value`", node.end);
}

function decode(node: JsonNode, schema: Schema, force: number | null): unknown {
  try {
    return decodeValue(node, schema, force);
  } catch (error) {
    if (error instanceof Invalid && error.index === null && force !== null) {
      throw new Invalid(error.message, force);
    }
    throw error;
  }
}

function decodeValue(node: JsonNode, schema: Schema, force: number | null): unknown {
  switch (schema.t) {
    case "usize":
      return decodeNumber(node, "usize", 4294967295);
    case "u32":
      return decodeNumber(node, "u32", 4294967295);
    case "string":
      if (node.type !== "string") throw invalidType(node, "a string");
      return node.value;
    case "bool":
      if (node.type !== "bool") throw invalidType(node, "a boolean");
      return node.value;
    case "opt":
      return node.type === "null" ? null : decode(node, schema.inner, force);
    case "seq":
      if (node.type !== "array") throw invalidType(node, "a sequence");
      return node.items.map((item) => decode(item, schema.item, force));
    case "map": {
      if (node.type !== "object") throw invalidType(node, "a map");
      const result: Record<string, unknown> = {};
      const keys = new Set<string>();
      for (const entry of node.entries) {
        if (keys.has(entry.key))
          throw new Invalid(`duplicate field \`${entry.key}\``, entry.keyEnd);
        keys.add(entry.key);
        result[entry.key] = decode(entry.value, schema.value, force);
      }
      return result;
    }
    case "unit-enum":
      if (node.type === "string") {
        if (!schema.variants.includes(node.value)) {
          throw new Invalid(unknownVariant(node.value, schema.variants), node.end);
        }
        return node.value;
      }
      if (node.type === "object" && node.entries.length > 0) {
        const entry = node.entries[0] as JsonEntry;
        if (!schema.variants.includes(entry.key)) {
          throw new Invalid(unknownVariant(entry.key, schema.variants), entry.keyEnd);
        }
      }
      throw new Invalid("expected value", node.start + 1);
    case "ratio": {
      const value = decodeObject(
        node,
        record("Dimensions", [
          ["width", { t: "u32" }],
          ["height", { t: "u32" }],
        ]) as Extract<Schema, { t: "struct" }>,
        force,
      );
      if (value.width === 0 || value.height === 0) {
        throw new Invalid("Ratio dimensions must be positive", null);
      }
      return value;
    }
    case "struct":
      return decodeObject(node, schema, force);
    case "adjacent":
      return decodeAdjacent(node, schema, force);
  }
}

function unsafeIntegers(value: unknown): boolean {
  if (typeof value === "number") return Math.abs(value) > MAX_SAFE_INTEGER;
  if (Array.isArray(value)) return value.some(unsafeIntegers);
  if (typeof value === "object" && value !== null) return Object.values(value).some(unsafeIntegers);
  return false;
}

function parseInput<T>(value: unknown, schema: Schema): T {
  const json = JSON.stringify(value) ?? "null";
  let decoded: unknown;
  try {
    decoded = decode(new Parser(json).parse(), schema, null);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const column = error.index === null ? json.length : utf8Length(json.slice(0, error.index));
    const message = `${error.message} at line 1 column ${column}`;
    throw new YomiloError({
      ...simpleError("invalid-input", "invalid-input-json", message),
      inputLocation: { line: 1, column },
    });
  }
  if (unsafeIntegers(decoded)) {
    throw new YomiloError(
      simpleError(
        "invalid-input",
        "unsafe-json-integer",
        "JSON integers must fit JavaScript's exact integer range",
      ),
    );
  }
  return decoded as T;
}

export function parseCursor(value: Cursor | null): Cursor | null {
  return parseInput<Cursor | null>(value, CURSOR);
}

export function parseSyntax(value: Syntax): Syntax {
  return parseInput<Syntax>(value, SYNTAX);
}

export function parseSegment(value: Segment): Segment {
  return parseInput<Segment>(value, SEGMENT);
}

export function parseInputState(value: string): InputState {
  if (value === "partial" || value === "complete") return value;
  throw new YomiloError(
    simpleError(
      "invalid-input",
      "invalid-input-state",
      unknownVariant(String(value), ["partial", "complete"]),
    ),
  );
}
