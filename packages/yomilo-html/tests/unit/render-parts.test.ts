import { expect, test } from "bun:test";
import { prepareSource, renderHtml, testInputs } from "../utils/prepare.js";

test("a line break inside a paragraph is drawn as a line break whatever the script", async () => {
  const document = await prepareSource(
    "# 題\n\n@owner\nこんな感じ\nEnglish\nwords\n",
    testInputs(),
  );
  expect(renderHtml(document).html).toContain("<p>@owner<br>こんな感じ<br>English<br>words</p>");
});
