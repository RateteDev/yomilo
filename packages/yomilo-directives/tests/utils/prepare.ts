import { createYomilo } from "@yomilo/core";
import { type ImageHost, image } from "@yomilo/directives/image";
import { svg } from "@yomilo/directives/svg";
import { type TweetHost, tweetCard } from "@yomilo/directives/tweet-card";
import { type PageHost, urlCard } from "@yomilo/directives/url-card";
import { type VideoHost, video } from "@yomilo/directives/video";

const yomilo = createYomilo({
  directives: [image, video, urlCard, tweetCard, svg],
  rules: [],
});

export type Hosts = ImageHost & VideoHost & PageHost & TweetHost;

export const reference = (value: string) => ({ type: "reference", reference: value }) as const;

export const hosts: Hosts = {
  image: (src: string) => reference(`https://cdn.example/${src}`),
  video: (src: string) => reference(`https://cdn.example/${src}`),
  page: () => ({ title: { type: "available", value: "T" }, icon: { type: "missing" } }) as const,
  tweet: () => ({ type: "not-requested" }) as const,
};

export async function preparedData(source: string, host: Hosts = hosts): Promise<unknown> {
  const segments = yomilo.check(source).segments;
  const ready = await yomilo.prepare(segments, host);
  const segment = ready[0];
  if (segment?.type !== "block" || segment.node.type !== "directive") {
    throw new Error("Expected a directive block");
  }
  return segment.node.data;
}
