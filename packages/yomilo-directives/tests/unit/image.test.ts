import { expect, test } from "bun:test";
import { hosts, preparedData, reference } from "../utils/prepare.ts";

test("the image plugin passes the src to the host and keeps its delivery", async () => {
  expect(await preparedData('::image{src="a.png"}\n')).toEqual({
    delivery: reference("https://cdn.example/a.png"),
  });
});

test("the image plugin refuses a delivery with an unsafe reference", async () => {
  const host = { ...hosts, image: () => reference("javascript:alert(1)") };
  await expect(preparedData('::image{src="a.png"}\n', host)).rejects.toThrow(
    'Unsafe delivery or metadata reference "javascript:alert(1)"',
  );
});
