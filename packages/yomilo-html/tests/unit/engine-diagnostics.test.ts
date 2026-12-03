import { expect, test } from "bun:test";
import { formatRejectedSegments } from "@yomilo/html/engine";
import { segment } from "@yomilo/wasm";
import { yomilo } from "../utils/prepare.js";

test("formats every rejected segment's diagnostics with source positions and related declarations", () => {
  const rejected = segment(
    "# Title\n\n#### Too deep\n\n![図](image.png)\n",
    null,
    "complete",
    yomilo.syntax,
    "",
  );
  const message = formatRejectedSegments("article.md", rejected.segments);
  expect(message).toStartWith("article.md\n  structure: 2 segment(s)");
  expect(message).toContain(
    "3:1  unsupported unsupported-syntax: Only h1, h2, and h3 headings are supported",
  );
  expect(message).toContain(
    "5:1  unsupported unsupported-syntax: Markdown images are not supported",
  );
  const duplicate = segment(
    '# Title\n\n::image{src="a.png" src="b.png"}\n',
    null,
    "complete",
    yomilo.syntax,
    "",
  );
  const related = formatRejectedSegments("duplicate.md", duplicate.segments);
  expect(related).toContain("related: First declaration");
  expect(related).toContain("3:9");
  expect(
    formatRejectedSegments(
      "valid.md",
      segment("# Title\n", null, "complete", yomilo.syntax, "").segments,
    ),
  ).toBe(null);
});
