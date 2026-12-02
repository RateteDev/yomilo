import { createYomilo } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { codeGroup } from "@yomilo/directives/code-group";
import { image } from "@yomilo/directives/image";
import { svg } from "@yomilo/directives/svg";
import { tweetCard } from "@yomilo/directives/tweet-card";
import { urlCard } from "@yomilo/directives/url-card";
import { video } from "@yomilo/directives/video";
import { calloutHtml } from "@yomilo/html/directives/callout";
import { codeGroupHtml } from "@yomilo/html/directives/code-group";
import { imageHtml } from "@yomilo/html/directives/image";
import { svgHtml } from "@yomilo/html/directives/svg";
import { tweetCardHtml } from "@yomilo/html/directives/tweet-card";
import { urlCardHtml } from "@yomilo/html/directives/url-card";
import { videoHtml } from "@yomilo/html/directives/video";
import { createHtmlRenderer } from "@yomilo/html/engine";
import type { PreparationInputs, RenderSegment } from "@yomilo/wasm";
import * as engine from "@yomilo/wasm";

export const yomilo = createYomilo({
  engine,
  directives: [callout, codeGroup, svg, image, video, urlCard, tweetCard],
  rules: [],
});

export const renderHtml = createHtmlRenderer(yomilo, {
  callout: calloutHtml,
  "code-group": codeGroupHtml,
  svg: svgHtml,
  image: imageHtml,
  video: videoHtml,
  "url-card": urlCardHtml,
  "tweet-card": tweetCardHtml,
});

export function prepareSource(source: string, inputs: PreparationInputs): RenderSegment[] {
  return engine
    .segment(source, null, "complete", yomilo.syntax)
    .segments.map((item) => engine.prepareSegment(item, inputs));
}
