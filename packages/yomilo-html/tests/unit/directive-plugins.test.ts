import { expect, test } from "bun:test";
import { createYomilo, defineDirective } from "@yomilo/core";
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
  expect(html).toContain(
    '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="手順"></iframe>',
  );
});
