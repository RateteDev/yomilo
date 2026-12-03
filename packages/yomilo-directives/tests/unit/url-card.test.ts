import { expect, test } from "bun:test";
import { checkPageFetch, parsePageFetch } from "../../src/url-card/page.ts";
import { interpretPageTitle } from "../../src/url-card.ts";

const icon = { state: "available", value: { kind: "reference", value: { reference: "icon.png" } } };

function rejection(value: unknown): string {
  try {
    checkPageFetch(parsePageFetch(value));
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("The page fetch was accepted");
}

test("og:title is read when its property comes before the content", () => {
  expect(interpretPageTitle('<meta property="og:title" content="Heading">')).toBe("Heading");
});

test("og:title is read when its content comes before the property", () => {
  expect(interpretPageTitle("<meta content='Heading' property='og:title'>")).toBe("Heading");
});

test("og:title is read from a name attribute and tag names are case-insensitive", () => {
  expect(interpretPageTitle("<META CONTENT='Heading' NAME='og:title'>")).toBe("Heading");
});

test("og:title wins over the title element", () => {
  expect(
    interpretPageTitle('<title>Fallback</title><meta property="og:title" content="Chosen">'),
  ).toBe("Chosen");
});

test("the title element is used when there is no og:title", () => {
  expect(interpretPageTitle("<title>Fallback</title>")).toBe("Fallback");
});

test("the title element is trimmed of surrounding white space", () => {
  expect(interpretPageTitle("<title>\n  Padded 　</title>")).toBe("Padded");
});

test("a title element of only white space gives no title", () => {
  expect(interpretPageTitle("<title> \n </title>")).toBeNull();
});

test("a page without a title gives no title", () => {
  expect(interpretPageTitle("<p>no title</p>")).toBeNull();
});

test("an empty og:title content is a title of zero length", () => {
  expect(interpretPageTitle('<meta property="og:title" content="">')).toBe("");
});

test("named entities of the HTML escape set are decoded", () => {
  expect(interpretPageTitle("<title>&lt;a&gt; &amp; &quot;b&quot; &apos;c&apos;</title>")).toBe(
    "<a> & \"b\" 'c'",
  );
});

test("a non-breaking space entity decodes to U+00A0", () => {
  expect(interpretPageTitle("<title>a&nbsp;b</title>")).toBe("a b");
});

test("decimal and hexadecimal character references are decoded", () => {
  expect(interpretPageTitle("<title>&#65;&#x42;&#X43;</title>")).toBe("ABC");
});

test("a character reference to a supplementary code point is decoded", () => {
  expect(interpretPageTitle("<title>&#x1F331;</title>")).toBe("\u{1f331}");
});

test("a character reference to NUL stays as written", () => {
  expect(interpretPageTitle("<title>&#0;</title>")).toBe("&#0;");
});

test("a character reference to a surrogate stays as written", () => {
  expect(interpretPageTitle("<title>&#xD800;</title>")).toBe("&#xD800;");
});

test("a character reference beyond U+10FFFF stays as written", () => {
  expect(interpretPageTitle("<title>&#x110000;</title>")).toBe("&#x110000;");
});

test("a character reference too large for 32 bits stays as written", () => {
  expect(interpretPageTitle("<title>&#99999999999999999999;</title>")).toBe(
    "&#99999999999999999999;",
  );
});

test("an unknown named entity stays as written", () => {
  expect(interpretPageTitle("<title>&copy;</title>")).toBe("&copy;");
});

test("an entity without its semicolon stays as written", () => {
  expect(interpretPageTitle("<title>&amp</title>")).toBe("&amp");
});

test("an entity is decoded once", () => {
  expect(interpretPageTitle("<title>&amp;lt;</title>")).toBe("&lt;");
});

test("a fetch whose title and icon are each in any state is accepted", () => {
  const titles = [
    { state: "available", value: "Title" },
    { state: "missing" },
    { state: "failed", value: { message: "Title fetch failed" } },
    { state: "not-requested" },
  ];
  const icons = [
    icon,
    { state: "missing" },
    { state: "failed", value: { message: "x" } },
    { state: "not-requested" },
  ];
  for (const title of titles) {
    for (const state of icons) {
      expect(parsePageFetch({ title, icon: state })).toEqual({ title, icon: state } as never);
    }
  }
});

test("an icon with an unsafe reference is rejected", () => {
  const unsafe = {
    state: "available",
    value: { kind: "reference", value: { reference: "javascript:alert(1)" } },
  };
  expect(rejection({ title: { state: "not-requested" }, icon: unsafe })).toBe(
    'Unsafe delivery or metadata reference "javascript:alert(1)": Reference must use a safe, unambiguous URI scheme',
  );
});

test("an embedded icon of a video type is rejected", () => {
  const video = {
    state: "available",
    value: { kind: "embedded", value: { mediaType: "video/mp4", bytes: "" } },
  };
  expect(rejection({ title: { state: "missing" }, icon: video })).toBe(
    'Expected an image MIME type, got "video/mp4"',
  );
});

test("a fetch without an icon is rejected", () => {
  expect(rejection({ title: { state: "missing" } })).toBe(
    'Invalid page fetch: missing field "icon"',
  );
});

test("a fetch with a field that does not exist is rejected", () => {
  expect(rejection({ title: { state: "missing" }, icon: { state: "missing" }, extra: 1 })).toBe(
    'Invalid page fetch: unknown field "extra"',
  );
});

test("a state that does not exist is rejected", () => {
  expect(rejection({ title: { state: "loading" }, icon: { state: "missing" } })).toBe(
    'Invalid page fetch.title.state: expected one of "available", "missing", "failed", "not-requested"',
  );
});

test("an available title without its value is rejected", () => {
  expect(rejection({ title: { state: "available" }, icon: { state: "missing" } })).toBe(
    'Invalid page fetch.title: missing field "value"',
  );
});

test("a failed state without its message is rejected", () => {
  expect(rejection({ title: { state: "failed", value: {} }, icon: { state: "missing" } })).toBe(
    'Invalid page fetch.title.value: missing field "message"',
  );
});

test("a missing state that carries a value is rejected", () => {
  expect(rejection({ title: { state: "missing", value: "x" }, icon: { state: "missing" } })).toBe(
    "Invalid page fetch.title.value: expected no value",
  );
});
