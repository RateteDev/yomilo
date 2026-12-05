import { expect, test } from "bun:test";
import { sourceSpan, spanText } from "@yomilo/core";

const source = "a😀\r\nb";

test("a span counts UTF-16 units and treats CRLF as one line break", () => {
  const pair = sourceSpan(source, 1, 3);
  expect(pair).toEqual({
    start: { offset: 1, line: 1, column: 2 },
    end: { offset: 3, line: 1, column: 4 },
  });
  expect(spanText(source, pair)).toBe("😀");
  expect(sourceSpan(source, 5, 6)).toEqual({
    start: { offset: 5, line: 2, column: 1 },
    end: { offset: 6, line: 2, column: 2 },
  });
  expect(spanText(source, sourceSpan(source, 3, 6))).toBe("\r\nb");
});

test("a span outside the source, reversed, fractional or inside a surrogate pair is refused", () => {
  for (const [start, end] of [
    [-1, 1],
    [0, 7],
    [3, 2],
    [0.5, 1],
    [2, 3],
    [0, 2],
  ] as const) {
    expect(() => sourceSpan(source, start, end)).toThrow(RangeError);
  }
});
