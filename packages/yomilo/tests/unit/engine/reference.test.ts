import { expect, test } from "bun:test";
import { checkReference } from "../../../src/engine/index.ts";

const MESSAGE = "Reference must use a safe, unambiguous URI scheme";

test("relative references and https URLs are safe", () => {
  for (const value of [
    "figure.png",
    "./a/b.png",
    "../up?x=1#y",
    "#anchor",
    "?query",
    "/absolute/path",
    "a:b/c-is-relative-because-colon-comes-after-a-slash".replace(":", "/"),
    "https://example.com",
    "http://example.com/path?x#y",
    "HTTPS://EXAMPLE.COM",
    "日本語/画像.png",
  ]) {
    expect(checkReference(value, false)).toBeNull();
  }
  expect(checkReference("https://example.com/a", true)).toBeNull();
  expect(checkReference("http://a", true)).toBeNull();
});

test("script, data, protocol-relative and malformed references are refused", () => {
  for (const value of [
    "",
    "//example.com/x",
    "javascript:alert(1)",
    "data:text/html,x",
    "mailto:a@example.com",
    "ftp://example.com",
    "https:example.com",
    "https:/example.com",
    "https://",
    "https:///path",
    "https://?x",
    "http://#x",
    ":x",
    "1a:b",
    "a b",
    "a\tb",
    "a\nb",
    "a\u0000b",
    "a　b",
    "a\u0085b",
    "a\\b",
    "javascript:x",
    "né:x",
  ]) {
    expect(checkReference(value, false)).toBe(MESSAGE);
  }
});

test("absolute references additionally need a scheme", () => {
  for (const value of ["figure.png", "/path", "#a", "?q", "./a"]) {
    expect(checkReference(value, true)).toBe(MESSAGE);
  }
  expect(checkReference("https://example.com", true)).toBeNull();
});

test("a colon after the first path, query or fragment delimiter does not start a scheme", () => {
  expect(checkReference("a/b:c", false)).toBeNull();
  expect(checkReference("a?b:c", false)).toBeNull();
  expect(checkReference("a#b:c", false)).toBeNull();
  expect(checkReference("a/b:c", true)).toBe(MESSAGE);
});
