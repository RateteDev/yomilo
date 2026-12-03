import { expect, test } from "bun:test";
import {
  prepareSegment,
  type Segment,
  type Syntax,
  segment,
  YomiloError,
} from "../../../src/engine/index.ts";

const SPAN = {
  start: { byteOffset: 0, line: 1, column: 1 },
  end: { byteOffset: 0, line: 1, column: 1 },
};

function message(call: () => unknown): string {
  try {
    call();
  } catch (error) {
    if (error instanceof YomiloError) return error.message;
    throw error;
  }
  return "";
}

function syntax(value: unknown): string {
  return message(() => segment("a", null, "complete", value as Syntax, ""));
}

function prepared(value: unknown): string {
  return message(() => prepareSegment(value as Segment));
}

function paragraph(content: unknown) {
  return {
    index: 0,
    content: { kind: "block", value: { kind: "paragraph", value: { content } } },
    span: SPAN,
  };
}

test("syntax declarations are checked the way serde checks them", () => {
  expect(syntax({ directives: [{ name: "a", content: "none", attributes: [], extra: 1 }] })).toBe(
    "unknown field `extra`, expected one of `name`, `content`, `attributes` at line 1 column 67",
  );
  expect(syntax({ directives: [{ name: "a", content: "html", attributes: [] }] })).toBe(
    "unknown variant `html`, expected one of `none`, `markdown`, `text`, `code-entries` at line 1 column 43",
  );
  expect(
    syntax({
      directives: [
        {
          name: "a",
          content: "none",
          attributes: [{ name: "b", type: "string", required: "yes" }],
        },
      ],
    }),
  ).toBe('invalid type: string "yes", expected a boolean at line 1 column 102');
  expect(syntax({ directives: [{ name: "a", content: "none" }] })).toBe(
    "missing field `attributes` at line 1 column 44",
  );
  expect(syntax({ directives: [{ name: 5, content: "none", attributes: [] }] })).toBe(
    "invalid type: integer `5`, expected a string at line 1 column 24",
  );
  expect(syntax({ directives: [null] })).toBe(
    "invalid type: null, expected struct DirectiveSyntax at line 1 column 19",
  );
  expect(syntax({ directives: "x" })).toBe(
    'invalid type: string "x", expected a sequence at line 1 column 17',
  );
  expect(syntax([])).toBe(
    "invalid length 0, expected struct Syntax with 1 element at line 1 column 2",
  );
  expect(syntax(null)).toBe("invalid type: null, expected struct Syntax at line 1 column 4");
  expect(syntax({ directives: [{ name: "a", content: 5, attributes: [] }] })).toBe(
    "expected value at line 1 column 38",
  );
  expect(syntax({ directives: [{ name: "a", content: { x: 1 }, attributes: [] }] })).toBe(
    "unknown variant `x`, expected one of `none`, `markdown`, `text`, `code-entries` at line 1 column 41",
  );
});

test("segments are checked the way serde checks them", () => {
  const heading = (level: string) => ({
    index: 0,
    content: {
      kind: "block",
      value: { kind: "heading", value: { level, fold: "none", content: [], id: null } },
    },
    span: SPAN,
  });
  expect(prepared(heading("h9"))).toBe(
    "unknown variant `h9`, expected one of `h1`, `h2`, `h3` at line 1 column 84",
  );
  expect(
    prepared({
      index: 0,
      content: { kind: "block", value: { kind: "thematic-break", value: 5 } },
      span: SPAN,
    }),
  ).toBe(
    "invalid type: integer `5`, expected unit variant BlockNode::ThematicBreak at line 1 column 79",
  );
  expect(
    prepared({ index: 0, content: { kind: "block", value: { kind: "paragraph" } }, span: SPAN }),
  ).toBe("missing field `value` at line 1 column 65");
  expect(
    prepared({ index: 0, content: { value: { kind: "paragraph" }, kind: "block" }, span: SPAN }),
  ).toBe("missing field `value` at line 1 column 66");
  expect(prepared(paragraph(5))).toBe(
    "invalid type: integer `5`, expected a sequence at line 1 column 85",
  );
  expect(prepared(paragraph([{ kind: "text", value: 5 }]))).toBe(
    "invalid type: integer `5`, expected a string at line 1 column 109",
  );
  expect(prepared(paragraph([{ kind: "text" }]))).toBe(
    "missing field `value` at line 1 column 100",
  );
  expect(prepared(paragraph([{ kind: "text", value: "kept", unknown: 1 }]))).toBe("");
  expect(
    prepared({
      index: 0,
      content: {
        kind: "block",
        value: {
          kind: "directive",
          value: {
            name: "x",
            id: "i",
            attributes: [
              { name: "a", value: { kind: "ratio", value: { width: 0, height: 1 } }, span: SPAN },
            ],
            content: { kind: "none" },
          },
        },
      },
      span: SPAN,
    }),
  ).toBe("Ratio dimensions must be positive at line 1 column 175");
  expect(
    prepared({
      index: 0,
      content: { kind: "rejected", value: { source: "x", diagnostics: [], extra: 1 } },
      span: SPAN,
    }),
  ).toBe("unknown field `extra`, expected `source` or `diagnostics` at line 1 column 86");
  expect(
    prepared({
      index: 1.5,
      content: { kind: "rejected", value: { source: "x", diagnostics: [] } },
      span: SPAN,
    }),
  ).toBe("invalid type: floating point `1.5`, expected usize at line 1 column 12");
  expect(
    prepared({
      index: 2 ** 60,
      content: { kind: "rejected", value: { source: "x", diagnostics: [] } },
      span: SPAN,
    }),
  ).toBe("invalid value: integer `1152921504606847000`, expected usize at line 1 column 28");
  expect(prepared(5)).toBe("invalid type: integer `5`, expected struct Segment at line 1 column 1");
  expect(prepared(null)).toBe("invalid type: null, expected struct Segment at line 1 column 4");
  expect(prepared([])).toBe(
    "invalid length 0, expected struct Segment with 3 elements at line 1 column 2",
  );
  expect(prepared("x")).toBe(
    'invalid type: string "x", expected struct Segment at line 1 column 3',
  );
});

test("unknown fields of non-strict structures are dropped, not copied to the output", () => {
  const result = prepareSegment(
    paragraph([{ kind: "text", value: "kept", unknown: 1 }]) as unknown as Segment,
  );
  expect(result).toEqual({
    index: 0,
    content: {
      kind: "block",
      value: { kind: "paragraph", value: { content: [{ kind: "text", value: "kept" }] } },
    },
  });
});

test("every input error is a YomiloError carrying a JSON API error", () => {
  try {
    prepareSegment({ index: 0 } as never);
  } catch (error) {
    expect(error).toBeInstanceOf(YomiloError);
    expect(error).toBeInstanceOf(Error);
    const { details } = error as YomiloError;
    expect((error as YomiloError).name).toBe("YomiloError");
    expect(details).toEqual({
      kind: "invalid-input",
      message: "missing field `content` at line 1 column 11",
      diagnostics: [
        {
          class: "semantic",
          code: "invalid-input-json",
          message: "missing field `content` at line 1 column 11",
          span: null,
          related: [],
        },
      ],
      preparation: null,
      inputLocation: { line: 1, column: 11 },
    });
    return;
  }
  throw new Error("Expected an error");
});
