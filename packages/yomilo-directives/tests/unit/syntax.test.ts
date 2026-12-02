import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { callout } from "@yomilo/directives/callout";
import { codeGroup } from "@yomilo/directives/code-group";
import { image } from "@yomilo/directives/image";
import { svg } from "@yomilo/directives/svg";
import { tweetCard } from "@yomilo/directives/tweet-card";
import { urlCard } from "@yomilo/directives/url-card";
import { video } from "@yomilo/directives/video";

test("the plugins declare the syntax that the core tests run against", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../../../../crates/yomilo-core/tests/fixtures/syntax.json", import.meta.url),
      "utf8",
    ),
  );
  expect({
    directives: [callout, codeGroup, svg, image, video, urlCard, tweetCard].map(
      (plugin) => plugin.syntax,
    ),
  }).toEqual(fixture);
});
