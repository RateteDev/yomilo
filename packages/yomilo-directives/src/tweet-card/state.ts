import {
  checkMediaDelivery,
  checkSafeReference,
  type MediaDelivery,
  type MediaDimensions,
  type MediaKind,
  parseDimensions,
  parseMediaDelivery,
} from "../media.ts";
import { array, fail, field, integer, noValue, nullable, record, tagged, text } from "../shape.ts";

export type TweetDateTime =
  | { readonly kind: "original"; readonly value: string }
  | { readonly kind: "unix-seconds"; readonly value: number }
  | { readonly kind: "unix-milliseconds"; readonly value: number };

export interface TweetAuthor {
  readonly name: string;
  readonly handle: string;
  readonly profileHref: string;
  readonly avatar: MediaDelivery | null;
}

export interface TweetCounts {
  readonly replies: number | null;
  readonly reposts: number | null;
  readonly likes: number | null;
  readonly quotes: number | null;
  readonly views: number | null;
  readonly bookmarks: number | null;
}

export interface TweetLink {
  readonly start: number;
  readonly end: number;
  readonly href: string;
}

export interface TweetMedia {
  readonly kind: MediaKind;
  readonly delivery: MediaDelivery;
  readonly alt: string | null;
  readonly dimensions: MediaDimensions | null;
  readonly poster: MediaDelivery | null;
}

export interface TweetData {
  readonly id: string;
  readonly author: TweetAuthor;
  readonly text: string;
  readonly createdAt: TweetDateTime;
  readonly counts: TweetCounts;
  readonly links: TweetLink[];
  readonly media: TweetMedia[];
}

export type TweetUnavailableReason =
  | { readonly kind: "missing" }
  | { readonly kind: "failed"; readonly value: { readonly message: string } };

export type TweetState =
  | { readonly state: "available"; readonly value: TweetData }
  | { readonly state: "unavailable"; readonly value: { readonly reason: TweetUnavailableReason } }
  | { readonly state: "not-requested" };

const COUNT_KEYS = ["replies", "reposts", "likes", "quotes", "views", "bookmarks"] as const;
const MAX_USIZE = 4294967295;

function parseDateTime(value: unknown, path: string): TweetDateTime {
  const { name, fields } = tagged(
    value,
    path,
    "kind",
    ["original", "unix-seconds", "unix-milliseconds"],
    false,
  );
  if (name === "original") return { kind: "original", value: field(fields, "value", path, text) };
  const count = field(fields, "value", path, (item, itemPath) =>
    integer(item, itemPath, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
  );
  return name === "unix-seconds"
    ? { kind: "unix-seconds", value: count }
    : { kind: "unix-milliseconds", value: count };
}

function parseAuthor(value: unknown, path: string): TweetAuthor {
  const fields = record(value, path, ["name", "handle", "profileHref", "avatar"], true);
  return {
    name: field(fields, "name", path, text),
    handle: field(fields, "handle", path, text),
    profileHref: field(fields, "profileHref", path, text),
    avatar: nullable(fields, "avatar", path, parseMediaDelivery),
  };
}

function parseCounts(value: unknown, path: string): TweetCounts {
  const fields = record(value, path, COUNT_KEYS, true);
  const count = (key: (typeof COUNT_KEYS)[number]): number | null =>
    nullable(fields, key, path, (item, itemPath) =>
      integer(item, itemPath, 0, Number.MAX_SAFE_INTEGER),
    );
  return {
    replies: count("replies"),
    reposts: count("reposts"),
    likes: count("likes"),
    quotes: count("quotes"),
    views: count("views"),
    bookmarks: count("bookmarks"),
  };
}

function parseLink(value: unknown, path: string): TweetLink {
  const fields = record(value, path, ["start", "end", "href"], true);
  const offset = (item: unknown, itemPath: string) => integer(item, itemPath, 0, MAX_USIZE);
  return {
    start: field(fields, "start", path, offset),
    end: field(fields, "end", path, offset),
    href: field(fields, "href", path, text),
  };
}

function parseMedia(value: unknown, path: string): TweetMedia {
  const fields = record(value, path, ["kind", "delivery", "alt", "dimensions", "poster"], true);
  const kind = fields.kind;
  if (kind !== "image" && kind !== "video") return fail(`${path}.kind`, '"image" or "video"');
  return {
    kind,
    delivery: field(fields, "delivery", path, parseMediaDelivery),
    alt: nullable(fields, "alt", path, text),
    dimensions: nullable(fields, "dimensions", path, parseDimensions),
    poster: nullable(fields, "poster", path, parseMediaDelivery),
  };
}

function parseData(value: unknown, path: string): TweetData {
  const fields = record(
    value,
    path,
    ["id", "author", "text", "createdAt", "counts", "links", "media"],
    true,
  );
  return {
    id: field(fields, "id", path, text),
    author: field(fields, "author", path, parseAuthor),
    text: field(fields, "text", path, text),
    createdAt: field(fields, "createdAt", path, parseDateTime),
    counts: field(fields, "counts", path, parseCounts),
    links: field(fields, "links", path, (item, itemPath) => array(item, itemPath, parseLink)),
    media: field(fields, "media", path, (item, itemPath) => array(item, itemPath, parseMedia)),
  };
}

function parseReason(value: unknown, path: string): TweetUnavailableReason {
  const { name, fields } = tagged(value, path, "kind", ["missing", "failed"], false);
  if (name === "missing") {
    noValue(fields, path);
    return { kind: "missing" };
  }
  const content = field(fields, "value", path, (item, itemPath) =>
    record(item, itemPath, [], false),
  );
  return { kind: "failed", value: { message: field(content, "message", `${path}.value`, text) } };
}

export function parseTweetState(value: unknown): TweetState {
  const path = "tweet state";
  const { name, fields } = tagged(
    value,
    path,
    "state",
    ["available", "unavailable", "not-requested"],
    true,
  );
  if (name === "available") {
    return { state: "available", value: field(fields, "value", path, parseData) };
  }
  if (name === "unavailable") {
    const content = field(fields, "value", path, (item, itemPath) =>
      record(item, itemPath, ["reason"], true),
    );
    return {
      state: "unavailable",
      value: { reason: field(content, "reason", `${path}.value`, parseReason) },
    };
  }
  noValue(fields, path);
  return { state: "not-requested" };
}

function startsCharacter(bytes: Uint8Array, offset: number): boolean {
  return offset === bytes.length || ((bytes[offset] as number) & 0xc0) !== 0x80;
}

export function checkTweetState(state: TweetState): void {
  if (state.state !== "available") return;
  const tweet = state.value;
  checkSafeReference(tweet.author.profileHref, true);
  if (tweet.author.avatar !== null) checkMediaDelivery(tweet.author.avatar, "image");
  const bytes = new TextEncoder().encode(tweet.text);
  let end = 0;
  for (const link of tweet.links) {
    if (
      link.start < end ||
      link.start >= link.end ||
      link.end > bytes.length ||
      !startsCharacter(bytes, link.start) ||
      !startsCharacter(bytes, link.end)
    ) {
      throw new Error(
        "Tweet links must have ordered, nonoverlapping UTF-8 byte ranges within the original text",
      );
    }
    checkSafeReference(link.href, true);
    end = link.end;
  }
  for (const media of tweet.media) {
    if (
      media.dimensions !== null &&
      (media.dimensions.width === 0 || media.dimensions.height === 0)
    ) {
      throw new Error("Tweet media dimensions must be positive");
    }
    checkMediaDelivery(media.delivery, media.kind);
    if (media.poster !== null) checkMediaDelivery(media.poster, "image");
  }
}
