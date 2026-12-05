import { expect, test } from "bun:test";
import { preparedData } from "../utils/prepare.ts";

test("the tweet-card plugin keeps the state of the host", async () => {
  expect(await preparedData('::tweet-card{href="https://x.com/a/status/1"}\n')).toEqual({
    type: "not-requested",
  });
});
