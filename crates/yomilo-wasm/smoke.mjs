import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import {
  checkCanonical,
  formatSource,
  prepareSegment,
  segment,
  YomiloError,
} from "./index.js";
// index.jsが初期化した同じ読み込み口を、包む前の出力との比較に使う。
import * as raw from "./pkg/yomilo_wasm.js";

const path = process.argv[2];
if (!path) throw new Error("Usage: node smoke.mjs <markdown-file>");
const source = await readFile(path, "utf8");
const syntax = JSON.parse(
  await readFile(new URL("../yomilo-core/tests/fixtures/syntax.json", import.meta.url), "utf8"),
);

const batch = segment(source, null, "complete", syntax, "");
assert.deepEqual(batch, JSON.parse(raw.segment(source, "null", "complete", JSON.stringify(syntax), "")));
assert.equal(batch.pending, "");
for (const item of batch.segments) assert.notEqual(item.content.kind, "rejected");

const ready = batch.segments.map((item) => prepareSegment(item));
const json = JSON.stringify(
  batch.segments.map((item) =>
    JSON.parse(raw.prepareSegment(JSON.stringify(item))),
  ),
);
assert.deepEqual(ready, JSON.parse(json));
const canonical = formatSource(source, syntax);
assert.equal(formatSource(canonical, syntax), canonical);
assert.equal(checkCanonical(canonical, syntax).canonical, true);

function visit(blocks, callback) {
  for (const block of blocks) {
    callback(block);
    if (block.kind === "list")
      for (const item of block.value.items) visit(item.blocks, callback);
    if (block.kind === "quote") visit(block.value.blocks, callback);
    if (block.kind === "directive" && block.value.content.kind === "blocks")
      visit(block.value.content.value, callback);
  }
}
const kinds = {};
visit(
  ready.flatMap((item) => (item.content.kind === "block" ? [item.content.value] : [])),
  (block) => {
    kinds[block.kind] = (kinds[block.kind] ?? 0) + 1;
  },
);
function noSpans(value) {
  if (value === null || typeof value !== "object") return;
  assert.equal(Object.hasOwn(value, "span"), false);
  assert.equal(Object.hasOwn(value, "byteOffset"), false);
  for (const child of Object.values(value)) noSpans(child);
}
noSpans(ready);

const unsupported = segment("#### Unsupported heading\n", null, "complete", { directives: [] }, "").segments;
assert.equal(unsupported[0].content.kind, "rejected");
assert.equal(unsupported[0].content.value.diagnostics[0].span.start.line, 1);
try {
  segment("", { ...batch.cursor, offset: 1 }, "partial", { directives: [] }, "");
  throw new Error("A cursor outside the source was accepted");
} catch (error) {
  assert.ok(error instanceof YomiloError);
  assert.equal(error.details.kind, "invalid-input");
}

console.error(
  JSON.stringify({
    ok: true,
    jsonBytes: Buffer.byteLength(json),
    segments: ready.length,
    kinds,
  }),
);
process.stdout.write(`${json}\n`);
