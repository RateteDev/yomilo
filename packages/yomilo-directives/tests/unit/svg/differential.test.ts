import { describe, expect, test } from "bun:test";
import type { SvgCheck, ValidatedSvg } from "@yomilo/wasm";
import * as engine from "@yomilo/wasm";
import { checkSvg, namespaceSvg } from "../../../src/svg/index.ts";
import { debugString } from "../../../src/svg/text.ts";
import { id } from "../../../src/svg/value.ts";
import {
  type Case,
  generatedDocuments,
  hostileCases,
  mutants,
  policyMatrix,
  randomMutants,
  rustCases,
  valueFuzz,
} from "./corpus.ts";

type Outcome = { readonly returned: unknown } | { readonly thrown: string };

function attempt(run: () => unknown): Outcome {
  try {
    return { returned: run() };
  } catch (error) {
    return { thrown: error instanceof Error ? error.message : String(error) };
  }
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
}

function snippet(text: string): string {
  return text.length > 300 ? `${text.slice(0, 300)}... (${text.length} characters)` : text;
}

const PREFIXES = [
  "yomilo-svg-001",
  "p",
  "A-b_9",
  "1bad",
  "",
  "a b",
  "é",
  "x\ud800",
  "a".repeat(50),
];

const STRICTER_XML_PARSER = [
  /^Invalid SVG XML: \d+:\d+: malformed name: :/,
  /^Invalid SVG XML: \d+:\d+: unexpected close tag\.$/,
  /^Invalid SVG XML: \d+:\d+: unbound namespace prefix: "[^"]*"\.$/,
  /^Invalid SVG XML: \d+:\d+: duplicate attribute: xmlns\.$/,
  /^Invalid SVG XML: \d+:\d+: invalid attempt to undefine prefix in XML 1\.0$/,
  /^Invalid SVG XML: \d+:\d+: xmlns prefix must be bound to /,
  /^Invalid SVG XML: \d+:\d+: malformed character entity\.$/,
  /^Invalid SVG XML: \d+:\d+: may not assign a prefix \(even "xmlns"\) to the URI /,
  /^Invalid SVG XML: \d+:\d+: may not assign the xml namespace to another prefix\.$/,
  /^Invalid SVG XML: \d+:\d+: the default namespace may not be set to /,
  /^Invalid SVG XML: \d+:\d+: duplicate attribute: \{/,
];

function isStricterXmlParser(wasm: Outcome, typescript: Outcome): boolean {
  if (!("returned" in wasm) || !("returned" in typescript)) return false;
  const expected = wasm.returned as SvgCheck;
  const actual = typescript.returned as SvgCheck;
  if (actual.kind !== "invalid" || actual.value.length !== 1) return false;
  const [problem] = actual.value;
  if (problem === undefined || problem.line !== 1 || problem.column !== 1) return false;
  if (!STRICTER_XML_PARSER.some((pattern) => pattern.test(problem.message))) return false;
  return (
    expected.kind === "valid" ||
    !expected.value.some((entry) => entry.message.startsWith("Invalid SVG XML:"))
  );
}

interface Mismatch {
  readonly name: string;
  readonly text: string;
  readonly step: string;
  readonly wasm: Outcome;
  readonly typescript: Outcome;
}

interface Comparison {
  readonly mismatches: Mismatch[];
  readonly stricter: string[];
  readonly valid: number;
  readonly invalid: number;
}

function compare(cases: readonly Case[]): Comparison {
  const mismatches: Mismatch[] = [];
  const stricter: string[] = [];
  let valid = 0;
  let invalid = 0;
  for (const { name, text } of cases) {
    const wasm = attempt(() => engine.checkSvg(text));
    const typescript = attempt(() => checkSvg(text));
    if (canonical(wasm) !== canonical(typescript)) {
      if (isStricterXmlParser(wasm, typescript)) stricter.push(name);
      else mismatches.push({ name, text: snippet(text), step: "checkSvg", wasm, typescript });
      continue;
    }
    if (!("returned" in wasm)) continue;
    const result = wasm.returned as SvgCheck;
    if (result.kind !== "valid") {
      invalid += 1;
      continue;
    }
    valid += 1;
    for (const prefix of PREFIXES) {
      const expected = attempt(() => engine.namespaceSvg(result.value, prefix));
      const actual = attempt(() => namespaceSvg(result.value, prefix));
      if (canonical(expected) !== canonical(actual)) {
        mismatches.push({
          name,
          text: snippet(text),
          step: `namespaceSvg ${JSON.stringify(prefix)}`,
          wasm: expected,
          typescript: actual,
        });
      }
    }
  }
  return { mismatches, stricter, valid, invalid };
}

function group(label: string, cases: readonly Case[], expectations: (result: Comparison) => void) {
  test(`${label} (${cases.length} inputs)`, () => {
    const result = compare(cases);
    expect(result.mismatches.slice(0, 5)).toEqual([]);
    expectations(result);
  }, 120_000);
}

const GENERATED = generatedDocuments(3000);
const RANDOM = randomMutants(
  10000,
  [...rustCases, ...hostileCases].map((entry) => entry.text).filter((text) => text.length < 1500),
);
const VALUES = valueFuzz(10000);
const MATRIX = policyMatrix();
const MUTANTS = mutants();

describe("TypeScript SVG checker equals the WASM checker", () => {
  group("inputs used by the Rust tests, fixtures and conformance", rustCases, (result) => {
    expect(result.stricter).toEqual([]);
    expect(result.valid).toBeGreaterThanOrEqual(10);
  });

  group("hostile inputs", hostileCases, (result) => {
    expect(result.stricter).toEqual([
      "numeric reference too large for char",
      "colon element",
      "colon attribute",
      "xmlns colon attribute alias",
      "xmlns prefixed xmlns",
      "empty xmlns prefix value",
      "duplicate default namespace attributes",
    ]);
    expect(result.valid).toBeGreaterThan(50);
    expect(result.invalid).toBeGreaterThan(200);
  });

  group("attribute policy matrix", MATRIX, (result) => {
    expect(result.stricter).toEqual([]);
  });

  group("single edits of valid documents", MUTANTS, (result) => {
    expect(result.stricter.length).toBeGreaterThan(0);
    expect(result.valid).toBeGreaterThan(100);
  });

  group("random edits of the corpus", RANDOM, (result) => {
    expect(result.valid).toBeGreaterThan(100);
  });

  group("random attribute values", VALUES, () => {});

  group("generated documents with ids, references and animation", GENERATED, (result) => {
    expect(result.valid).toBeGreaterThan(500);
    expect(result.stricter).toEqual([]);
  });
});

describe("namespaceSvg input validation equals the WASM engine", () => {
  const real = engine.checkSvg(
    '<svg viewBox="0 0 10 10"><rect id="a" width="1" height="1"/><use href="#a"/></svg>',
  ) as Extract<SvgCheck, { kind: "valid" }>;
  const forged: [string, ValidatedSvg][] = [
    [
      "script source",
      { source: "<svg><script>alert(1)</script></svg>", elementNames: ["svg"], attributeNames: [] },
    ],
    ["wrong elements", { ...real.value, elementNames: ["svg"] }],
    ["wrong attributes", { ...real.value, attributeNames: [] }],
    [
      "reordered attributes",
      { ...real.value, attributeNames: [...real.value.attributeNames].reverse() },
    ],
    ["extra attribute", { ...real.value, attributeNames: [...real.value.attributeNames, "id"] }],
    ["unnormalized source", { ...real.value, source: `\n  <!-- c -->${real.value.source}\r\n` }],
    ["xml error source", { ...real.value, source: "<svg><g></svg>" }],
    ["prolog source", { ...real.value, source: `<?pi?>${real.value.source}` }],
  ];
  for (const [name, input] of forged) {
    for (const prefix of ["yomilo-svg-001", "1 bad"]) {
      test(`${name} with prefix ${JSON.stringify(prefix)}`, () => {
        const expected = attempt(() => engine.namespaceSvg(input, prefix));
        const actual = attempt(() => namespaceSvg(input, prefix));
        expect(canonical(actual)).toBe(canonical(expected));
      });
    }
  }
});

describe("Unicode predicates agree with Rust except where the runtime lacks newer code points", () => {
  test("id characters and Debug escapes over every XML character", () => {
    const characters: number[] = [];
    for (let code = 0x20; code <= 0x10ffff; code += 1) {
      if (code > 0x3ffff && code < 0xe0000) continue;
      if (code > 0xe0fff && code < 0xf0000) continue;
      if (code >= 0xf0100 && code < 0x10ff00) continue;
      if (code >= 0xd800 && code <= 0xdfff) continue;
      if (code === 0xfffe || code === 0xffff) continue;
      if (code === 0x20 || code === 0x22 || code === 0x26 || code === 0x3c) continue;
      characters.push(code);
    }
    const differences: number[] = [];
    for (let start = 0; start < characters.length; start += 2000) {
      const batch = characters.slice(start, start + 2000);
      const text = `<svg>${batch
        .map(
          (code) =>
            `<g id="a${String.fromCodePoint(code)}" o${code}="${String.fromCodePoint(code)}"/>`,
        )
        .join("")}</svg>`;
      const result = engine.checkSvg(text) as SvgCheck;
      if (result.kind !== "invalid") throw new Error("Expected unknown attributes to be refused");
      const rustInvalidId = new Set<number>();
      const rustDebug = new Map<number, string>();
      let pendingId = false;
      for (const problem of result.value) {
        if (problem.message.includes('attribute "id"')) {
          pendingId = true;
          continue;
        }
        const match =
          /attribute "o(\d+)", value (".*"): attribute is not in the element allowlist/s.exec(
            problem.message,
          );
        if (match?.[1] === undefined || match[2] === undefined) continue;
        const code = Number(match[1]);
        rustDebug.set(code, match[2]);
        if (pendingId) rustInvalidId.add(code);
        pendingId = false;
      }
      for (const code of batch) {
        const character = String.fromCodePoint(code);
        const sameId = id(`a${character}`) === !rustInvalidId.has(code);
        const sameDebug = debugString(character) === rustDebug.get(code);
        if (!(sameId && sameDebug)) differences.push(code);
      }
    }
    const assignedInRuntime = differences.filter(
      (code) => !/^\p{Cn}$/u.test(String.fromCodePoint(code)),
    );
    expect(assignedInRuntime).toEqual([]);
  }, 300_000);
});
