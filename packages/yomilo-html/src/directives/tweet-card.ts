import type { TweetData, TweetState } from "@yomilo/directives/tweet-card";
import type { Element } from "hast";
import {
  type DirectiveHtml,
  dataOf,
  resolveEngineMedia,
  stringAttribute,
} from "../render-parts.js";
import { buildTweetCard } from "../tweet-card-build.js";
import type { Diagnostic } from "../types.js";
import { buildUrlCard } from "../url-card.js";

function tweetDate(value: TweetData["createdAt"]): string {
  const date = new Date(
    value.kind === "unix-seconds"
      ? value.value * 1000
      : value.kind === "unix-milliseconds"
        ? value.value
        : value.value,
  );
  if (Number.isNaN(date.getTime())) {
    if (value.kind === "original") return value.value;
    throw new Error("Invalid tweet timestamp");
  }
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${jst.getUTCFullYear()}/${pad(jst.getUTCMonth() + 1)}/${pad(jst.getUTCDate())} ${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}`;
}

function tweetCard(href: string, tweet: TweetData, diagnostics: Diagnostic[]): Element {
  // TODO(engine-tweet-fields): エンジンの型には認証・返信先・引用投稿がなく、旧表示の該当部品は復元できない。
  const media = tweet.media.flatMap((item) => {
    const preview = item.kind === "video" ? item.poster : item.delivery;
    if (!preview) {
      diagnostics.push({ level: "warning", message: `Tweet video has no poster: ${href}` });
      return [];
    }
    return [
      {
        type: item.kind === "video" ? ("video" as const) : ("photo" as const),
        url: resolveEngineMedia(preview),
        altText: item.alt,
        width: item.dimensions?.width ?? 0,
        height: item.dimensions?.height ?? 0,
      },
    ];
  });
  const card = buildTweetCard({
    id: tweet.id,
    text: tweet.text,
    authorName: tweet.author.name,
    authorHandle: tweet.author.handle,
    authorAvatarUrl: tweet.author.avatar ? resolveEngineMedia(tweet.author.avatar) : "",
    isVerified: false,
    createdAt: tweetDate(tweet.createdAt),
    favoriteCount: tweet.counts.likes ?? 0,
    conversationCount: tweet.counts.replies ?? 0,
    inReplyToHandle: null,
    media,
    quotedTweet: null,
    permalink: href,
  });
  const prune = (node: Element): void => {
    node.children = node.children.filter((child) => {
      if (child.type !== "element") return true;
      const classes = child.properties.className;
      if (Array.isArray(classes)) {
        if (classes.includes("tweet-card__avatar") && !tweet.author.avatar) return false;
        if (classes.includes("tweet-card__stat--like") && tweet.counts.likes === null) return false;
        if (classes.includes("tweet-card__stat--reply") && tweet.counts.replies === null)
          return false;
      }
      if (child.tagName === "img") {
        if (child.properties.width === "0") delete child.properties.width;
        if (child.properties.height === "0") delete child.properties.height;
      }
      prune(child);
      return true;
    });
  };
  prune(card);
  return card;
}

export const tweetCardHtml: DirectiveHtml = (directive, context) => {
  const href = stringAttribute(directive, "href");
  if (href === null) throw new Error(`Directive ${directive.id} has no href`);
  const state = dataOf<TweetState>(directive);
  if (state.state === "available") {
    return [tweetCard(href, state.value, context.diagnostics)];
  }
  const card = buildUrlCard(href, { title: null, favicon: null });
  card.properties.dataIconState = "missing";
  return [card];
};
