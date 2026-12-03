import { expect, test } from "bun:test";
import { createYomilo, defineDirective } from "@yomilo/core";
import { image } from "@yomilo/directives/image";
import { imageHtml } from "@yomilo/html/directives/image";
import { createHtmlRenderer } from "@yomilo/html/engine";
import * as engine from "@yomilo/wasm";

const youtube = defineDirective({
  name: "youtube",
  content: "none",
  attributes: {
    id: { type: "string", required: true },
    title: { type: "string", required: true },
  },
});

test("a declared directive is drawn by the HTML renderer given for it", () => {
  const yomilo = createYomilo({ engine, directives: [youtube], rules: [] });
  const toHtml = createHtmlRenderer(yomilo, {
    youtube: (directive) => {
      const value = (name: string) =>
        directive.attributes.find((attribute) => attribute.name === name)?.value.value;
      return [
        {
          type: "element",
          tagName: "iframe",
          properties: {
            src: `https://www.youtube-nocookie.com/embed/${String(value("id"))}`,
            title: String(value("title")),
          },
          children: [],
        },
      ];
    },
  });
  const { segments } = yomilo.check('::youtube{id="dQw4w9WgXcQ" title="手順"}\n');
  const inputs = engine.defaultPreparationInputs();
  const html = toHtml(segments.map((segment) => engine.prepareSegment(segment, inputs))).html;
  expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
});

test("an element drawn by a plugin is numbered by its directive name without shifting image ids", () => {
  const yomilo = createYomilo({ engine, directives: [youtube, image], rules: [] });
  const toHtml = createHtmlRenderer(yomilo, {
    image: imageHtml,
    youtube: () => [
      { type: "element", tagName: "figure", properties: { className: ["media"] }, children: [] },
    ],
  });
  const inputs = engine.defaultPreparationInputs();
  inputs.images["a.png"] = { kind: "reference", value: { reference: "a.png" } };
  const { segments } = yomilo.check(
    '::youtube{id="dQw4w9WgXcQ" title="手順"}\n\n::image{src="a.png" alt="図"}\n',
  );
  const html = toHtml(segments.map((segment) => engine.prepareSegment(segment, inputs))).html;
  expect(html).toContain('id="youtube-001"');
  expect(html).toContain('id="image-001"');
});

test("an id prefix given to the check reaches every id in the HTML", () => {
  const yomilo = createYomilo({ engine, directives: [youtube, image], rules: [] });
  const toHtml = createHtmlRenderer(yomilo, {
    image: imageHtml,
    youtube: () => [{ type: "element", tagName: "figure", properties: {}, children: [] }],
  });
  const { segments } = yomilo.check('## 節\n\n::youtube{id="dQw4w9WgXcQ" title="手順"}\n', {
    idPrefix: "p1-",
  });
  const inputs = engine.defaultPreparationInputs();
  const html = toHtml(segments.map((segment) => engine.prepareSegment(segment, inputs))).html;
  expect(html).toContain('id="p1-section-01"');
  expect(html).toContain('id="p1-youtube-001"');
});
