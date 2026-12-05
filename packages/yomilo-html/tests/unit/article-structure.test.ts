import { expect, test } from "bun:test";
import type { Element, Root } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { elements, textOf } from "../utils/html.ts";
import { prepareSource, renderHtml, testInputs } from "../utils/prepare.js";

async function render(source: string) {
  const inputs = testInputs();
  for (const name of ["a.png", "b.png"]) {
    inputs.images[name] = { type: "reference", reference: name };
  }
  inputs.videos["a.mp4"] = { type: "reference", reference: "a.mp4" };
  return renderHtml(await prepareSource(source, inputs));
}

function byId(tree: Root, id: string): Element {
  const element = elements(tree).find((element) => element.properties.id === id);
  if (!element) throw new Error(`Missing element ${id}`);
  return element;
}

test("keeps public heading IDs positional and attaches them to the section containing the body", async () => {
  const result = await render(
    "# Title\n\nIntroduction\n\n## Repeated section\n\nFirst body\n\n### Repeated subsection\n\nFirst detail\n\n## Repeated section\n\nSecond body\n\n### Repeated subsection\n\nSecond detail",
  );
  expect(result.headings).toEqual([
    { depth: 2, text: "Repeated section", slug: "section-01" },
    { depth: 3, text: "Repeated subsection", slug: "section-01-01" },
    { depth: 2, text: "Repeated section", slug: "section-02" },
    { depth: 3, text: "Repeated subsection", slug: "section-02-01" },
  ]);
  const tree = fromHtmlIsomorphic(result.html, { fragment: true });
  const first = byId(tree, "section-01");
  expect(first.tagName).toBe("section");
  expect(first.children).toContain(byId(tree, "section-01-01"));
  expect(textOf(first)).toContain("First detail");
  expect(textOf(first)).not.toContain("Second body");
  expect(textOf(byId(tree, "section-02"))).toContain("Second detail");
  const headings = elements(tree).filter((element) => /^h[123]$/.test(element.tagName));
  expect(headings.every((heading) => heading.properties.id === undefined)).toBe(true);
});
