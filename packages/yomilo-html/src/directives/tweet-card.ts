import type { TweetData, TweetMedia, TweetState } from "@yomilo/directives/tweet-card";
import type { Element, ElementContent } from "hast";
import {
  type DirectiveHtml,
  dataOf,
  element,
  mediaSource,
  stringAttribute,
  text,
} from "../render-parts.js";
import { buildUrlCard } from "../url-card.js";

export interface TweetCardHtmlOptions {
  readonly timeZone: string;
}

const GRID = ["single", "double", "triple", "quad"] as const;

function count(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(value);
}

function postedAt(value: TweetData["createdAt"], format: Intl.DateTimeFormat): Element {
  const date = new Date(value.kind === "unix-seconds" ? value.value * 1000 : value.value);
  if (Number.isNaN(date.getTime())) {
    if (value.kind === "original") {
      return element("span", { className: ["tweet-card__date"] }, [text(value.value)]);
    }
    throw new Error("Invalid tweet timestamp");
  }
  return element("time", { className: ["tweet-card__date"], dateTime: date.toISOString() }, [
    text(format.format(date)),
  ]);
}

function mediaItem(item: TweetMedia): Element {
  const preview = item.kind === "video" ? item.poster : item.delivery;
  const size = item.dimensions;
  const image =
    preview === null
      ? []
      : [
          element("img", {
            src: mediaSource(preview),
            alt: item.alt ?? "",
            loading: "lazy",
            ...(size === null
              ? {}
              : { dataIntrinsicWidth: size.width, dataIntrinsicHeight: size.height }),
          }),
        ];
  const classes = ["tweet-card__media-item"];
  if (item.kind === "video") classes.push("tweet-card__media-video");
  return element("div", { className: classes }, image);
}

function stat(kind: "like" | "reply", value: number | null): Element[] {
  if (value === null) return [];
  return [
    element("span", { className: ["tweet-card__stat", `tweet-card__stat--${kind}`] }, [
      text(count(value)),
    ]),
  ];
}

function tweetCard(href: string, tweet: TweetData, format: Intl.DateTimeFormat): Element {
  const { author, media } = tweet;
  const body: ElementContent[] = [
    element("div", { className: ["tweet-card__text"] }, [text(tweet.text)]),
  ];
  if (media.length > 0) {
    const grid = GRID[Math.min(media.length, GRID.length) - 1] as string;
    body.push(
      element(
        "div",
        { className: ["tweet-card__media", `tweet-card__media--${grid}`] },
        media.map(mediaItem),
      ),
    );
  }
  return element(
    "a",
    { className: ["tweet-card"], href, target: "_blank", rel: ["noopener", "noreferrer"] },
    [
      element("div", { className: ["tweet-card__header"] }, [
        ...(author.avatar === null
          ? []
          : [
              element("img", {
                className: ["tweet-card__avatar"],
                src: mediaSource(author.avatar),
                alt: "",
                loading: "lazy",
              }),
            ]),
        element("div", { className: ["tweet-card__author"] }, [
          element("span", { className: ["tweet-card__name"] }, [text(author.name)]),
          element("span", { className: ["tweet-card__handle"] }, [text(`@${author.handle}`)]),
        ]),
      ]),
      element("div", { className: ["tweet-card__body"] }, body),
      element("div", { className: ["tweet-card__footer"] }, [
        postedAt(tweet.createdAt, format),
        ...stat("like", tweet.counts.likes),
        ...stat("reply", tweet.counts.replies),
      ]),
    ],
  );
}

export function tweetCardHtml(options: TweetCardHtmlOptions): DirectiveHtml {
  const format = new Intl.DateTimeFormat("ja-JP", {
    timeZone: options.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return (directive) => {
    const href = stringAttribute(directive, "href");
    if (href === null) throw new Error(`Directive ${directive.id} has no href`);
    const state = dataOf<TweetState>(directive);
    if (state.state === "available") return [tweetCard(href, state.value, format)];
    const card = buildUrlCard(href, { title: null, favicon: null });
    card.properties.dataIconState = "missing";
    return [card];
  };
}
