import { expect, test } from "bun:test";
import { interpretPageTitle } from "../../src/url-card/fetch.ts";
import { checkPageFetch } from "../../src/url-card/page.ts";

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

test("an embedded icon of a video type is rejected", () => {
  expect(() =>
    checkPageFetch({
      title: { state: "missing" },
      icon: {
        state: "available",
        value: { kind: "embedded", value: { mediaType: "video/mp4", bytes: "" } },
      },
    }),
  ).toThrow('Expected an image MIME type, got "video/mp4"');
});
