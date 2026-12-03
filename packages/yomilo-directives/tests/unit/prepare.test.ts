import { expect, test } from "bun:test";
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

const reference = (value: string) => ({ kind: "reference", value: { reference: value } }) as const;

const hosts: ImageHost & VideoHost & PageHost & TweetHost = {
  image: (src: string) => reference(`https://cdn.example/${src}`),
  video: (src: string) => reference(`https://cdn.example/${src}`),
  page: () => ({ title: { state: "available", value: "T" }, icon: { state: "missing" } }) as const,
  tweet: () => ({ state: "not-requested" }) as const,
};

async function prepared(source: string, host: typeof hosts = hosts) {
  const segments = yomilo.check(source).segments;
  const ready = await yomilo.prepare(segments, host);
  const content = ready[0]?.content;
  if (content?.kind !== "block" || content.value.kind !== "directive") {
    throw new Error("Expected a directive block");
  }
  return content.value.value.data;
}

test("the image plugin passes the src to the host and keeps its delivery", async () => {
  expect(await prepared('::image{src="a.png"}\n')).toEqual({
    delivery: reference("https://cdn.example/a.png"),
  });
});

test("the image plugin refuses a delivery with an unsafe reference", async () => {
  const host = { ...hosts, image: () => reference("javascript:alert(1)") };
  await expect(prepared('::image{src="a.png"}\n', host)).rejects.toThrow(
    'Unsafe delivery or metadata reference "javascript:alert(1)"',
  );
});

test("the image plugin refuses an embedded video", async () => {
  const host = {
    ...hosts,
    image: () => ({ kind: "embedded", value: { mediaType: "video/mp4", bytes: "" } }) as const,
  };
  await expect(prepared('::image{src="a.png"}\n', host)).rejects.toThrow(
    'Expected an image MIME type, got "video/mp4"',
  );
});

test("the video plugin passes the src to the host and keeps its delivery", async () => {
  expect(await prepared('::video{src="a.mp4"}\n')).toEqual({
    delivery: reference("https://cdn.example/a.mp4"),
  });
});

test("the video plugin refuses an embedded image", async () => {
  const host = {
    ...hosts,
    video: () => ({ kind: "embedded", value: { mediaType: "image/png", bytes: "" } }) as const,
  };
  await expect(prepared('::video{src="a.mp4"}\n', host)).rejects.toThrow(
    'Expected an video MIME type, got "image/png"',
  );
});

test("the url-card plugin keeps the page fetch of the host", async () => {
  expect(await prepared('::url-card{href="https://example.com"}\n')).toEqual({
    title: { state: "available", value: "T" },
    icon: { state: "missing" },
  });
});

test("the url-card plugin refuses an icon with an unsafe reference", async () => {
  const host = {
    ...hosts,
    page: () =>
      ({
        title: { state: "missing" },
        icon: { state: "available", value: reference("javascript:alert(1)") },
      }) as const,
  };
  await expect(prepared('::url-card{href="https://example.com"}\n', host)).rejects.toThrow(
    'Unsafe delivery or metadata reference "javascript:alert(1)"',
  );
});

test("the url-card plugin refuses a page fetch of the wrong shape", async () => {
  const host = { ...hosts, page: () => ({ title: { state: "missing" } }) as never };
  await expect(prepared('::url-card{href="https://example.com"}\n', host)).rejects.toThrow(
    'Invalid page fetch: missing field "icon"',
  );
});

test("the tweet-card plugin keeps the state of the host", async () => {
  expect(await prepared('::tweet-card{href="https://x.com/a/status/1"}\n')).toEqual({
    state: "not-requested",
  });
});

test("the tweet-card plugin refuses a state with an unknown tag", async () => {
  const host = { ...hosts, tweet: () => ({ state: "deleted" }) as never };
  await expect(prepared('::tweet-card{href="https://x.com/a/status/1"}\n', host)).rejects.toThrow(
    'Invalid tweet state.state: expected one of "available", "unavailable", "not-requested"',
  );
});

test("the svg plugin renames ids with the directive id and rewrites the references to them", async () => {
  const data = (await prepared(
    ':::svg{alt="図"}\n<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>\n:::\n',
  )) as { source: string };
  const id = /<linearGradient id="([^"]+)"/.exec(data.source)?.[1];
  expect(data.source).toContain(`fill="url(#${id})"`);
  expect(id).toStartWith("yomilo-svg-001-");
});
