import { expect, test } from "bun:test";
import { hosts, preparedData, reference } from "../utils/prepare.ts";

test("the video plugin passes the src to the host and keeps its delivery", async () => {
  expect(await preparedData('::video{src="a.mp4"}\n')).toEqual({
    delivery: reference("https://cdn.example/a.mp4"),
  });
});

test("the video plugin refuses a delivery with an unsafe reference", async () => {
  const host = { ...hosts, video: () => reference("javascript:alert(1)") };
  await expect(preparedData('::video{src="a.mp4"}\n', host)).rejects.toThrow(
    'Unsafe delivery or metadata reference "javascript:alert(1)"',
  );
});
