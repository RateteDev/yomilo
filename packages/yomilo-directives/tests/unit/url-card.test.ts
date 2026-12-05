import { expect, test } from "bun:test";
import { hosts, preparedData, reference } from "../utils/prepare.ts";

test("the url-card plugin keeps the page fetch of the host", async () => {
  expect(await preparedData('::url-card{href="https://example.com"}\n')).toEqual({
    title: { type: "available", value: "T" },
    icon: { type: "missing" },
  });
});

test("the url-card plugin refuses an icon with an unsafe reference", async () => {
  const host = {
    ...hosts,
    page: () =>
      ({
        title: { type: "missing" },
        icon: { type: "available", value: reference("javascript:alert(1)") },
      }) as const,
  };
  await expect(preparedData('::url-card{href="https://example.com"}\n', host)).rejects.toThrow(
    'Unsafe delivery or metadata reference "javascript:alert(1)"',
  );
});
