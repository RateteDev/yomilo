import { createYomilo, type RenderSegment } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { codeGroup } from "@yomilo/directives/code-group";
import { fold } from "@yomilo/directives/fold";
import { image } from "@yomilo/directives/image";
import type { MediaDelivery } from "@yomilo/directives/media";
import { svg } from "@yomilo/directives/svg";
import { type TweetState, tweetCard } from "@yomilo/directives/tweet-card";
import { type PageFetch, urlCard } from "@yomilo/directives/url-card";
import { video } from "@yomilo/directives/video";
import { highlight } from "@yomilo/highlight";
import { createHtmlRenderer } from "@yomilo/html";
import { calloutHtml } from "@yomilo/html/directives/callout";
import { codeGroupHtml } from "@yomilo/html/directives/code-group";
import { foldHtml } from "@yomilo/html/directives/fold";
import { imageHtml } from "@yomilo/html/directives/image";
import { svgHtml } from "@yomilo/html/directives/svg";
import { tweetCardHtml } from "@yomilo/html/directives/tweet-card";
import { urlCardHtml } from "@yomilo/html/directives/url-card";
import { videoHtml } from "@yomilo/html/directives/video";

export const yomilo = createYomilo({
  directives: [callout, codeGroup, fold, svg, image, video, urlCard, tweetCard],
  rules: [],
});

export const renderHtml = createHtmlRenderer(yomilo, {
  callout: calloutHtml,
  "code-group": codeGroupHtml,
  fold: foldHtml,
  svg: svgHtml,
  image: imageHtml,
  video: videoHtml,
  "url-card": urlCardHtml,
  "tweet-card": tweetCardHtml({ timeZone: "Asia/Tokyo" }),
});

export interface TestInputs {
  readonly images: Record<string, MediaDelivery>;
  readonly videos: Record<string, MediaDelivery>;
  readonly pages: Record<string, PageFetch>;
  readonly tweets: Record<string, TweetState>;
}

export function testInputs(): TestInputs {
  return { images: {}, videos: {}, pages: {}, tweets: {} };
}

function media(kind: string, table: Record<string, MediaDelivery>, src: string): MediaDelivery {
  const delivery = table[src];
  if (delivery === undefined) throw new Error(`Missing ${kind} delivery input for "${src}"`);
  return delivery;
}

export function prepareSource(source: string, inputs: TestInputs): Promise<RenderSegment[]> {
  return yomilo.prepare(yomilo.check(source).segments, {
    image: (src) => media("image", inputs.images, src),
    video: (src) => media("video", inputs.videos, src),
    page: (href) =>
      inputs.pages[href] ?? { title: { state: "not-requested" }, icon: { state: "not-requested" } },
    tweet: (href) => inputs.tweets[href] ?? { state: "not-requested" },
    highlight,
  });
}
