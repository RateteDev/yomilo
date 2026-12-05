import { expect, test } from "bun:test";
import { interpretPageTitle } from "../../../src/url-card/title.ts";

test("og:title is read in either attribute order, from property or name, in any case", () => {
  for (const html of [
    '<meta property="og:title" content="Heading">',
    "<meta content='Heading' property='og:title'>",
    "<META CONTENT='Heading' NAME='og:title'>",
  ]) {
    expect(interpretPageTitle(html)).toBe("Heading");
  }
});

test("og:title wins over the title element", () => {
  expect(
    interpretPageTitle('<title>Fallback</title><meta property="og:title" content="Chosen">'),
  ).toBe("Chosen");
});

test("the title element is used trimmed when there is no og:title", () => {
  expect(interpretPageTitle("<title>\n  Padded 　</title>")).toBe("Padded");
});

test("a page without a title or with a blank title gives no title", () => {
  expect([
    interpretPageTitle("<p>no title</p>"),
    interpretPageTitle("<title> \n </title>"),
  ]).toEqual([null, null]);
});

test("character references are decoded once", () => {
  expect(
    interpretPageTitle("<title>&lt;a&gt; &amp;lt; &quot;b&quot; &#65;&#x42; &#x1F331;</title>"),
  ).toBe('<a> &lt; "b" AB \u{1f331}');
});

test("references to invalid code points and unknown or unterminated entities stay as written", () => {
  for (const written of [
    "&#0;",
    "&#xD800;",
    "&#x110000;",
    "&#99999999999999999999;",
    "&copy;",
    "&amp",
  ]) {
    expect(interpretPageTitle(`<title>${written}</title>`)).toBe(written);
  }
});
