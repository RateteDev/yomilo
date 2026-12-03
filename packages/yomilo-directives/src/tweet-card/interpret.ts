import { decodeEntities } from "../entities.ts";
import type { MediaDelivery } from "../media.ts";
import { trim, wellFormed } from "../text.ts";
import {
  type JsonNumber,
  type JsonObject,
  JsonSyntaxError,
  type JsonValue,
  parseJson,
} from "./json.ts";
import type { TweetCounts, TweetMedia, TweetState } from "./state.ts";

const MAX_U32 = 4294967295n;
const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);

function isObject(value: JsonValue | undefined): value is JsonObject {
  return value instanceof Map;
}

function member(value: JsonValue | undefined, key: string): JsonValue | undefined {
  return isObject(value) ? value.get(key) : undefined;
}

function stringOf(value: JsonValue | undefined, key: string): string | null {
  const found = member(value, key);
  return typeof found === "string" ? found : null;
}

function unsignedOf(value: JsonValue | undefined): bigint | null {
  if (typeof value !== "object" || value === null || Array.isArray(value) || isObject(value)) {
    return null;
  }
  return (value as JsonNumber).unsigned;
}

function arrayOf(value: JsonValue | undefined): readonly JsonValue[] {
  return Array.isArray(value) ? value : [];
}

function replaceFirst(text: string, pattern: string, replacement: string): string {
  const index = text.indexOf(pattern);
  return index === -1
    ? text
    : text.slice(0, index) + replacement + text.slice(index + pattern.length);
}

function tweetText(root: JsonValue): string {
  let text = decodeEntities(stringOf(root, "text") ?? "");
  const entities = (key: string) => arrayOf(member(member(root, "entities"), key));
  for (const url of entities("urls")) {
    const short = stringOf(url, "url");
    const display = stringOf(url, "display_url");
    if (short !== null && display !== null) text = replaceFirst(text, short, display);
  }
  for (const media of entities("media")) {
    const short = stringOf(media, "url");
    if (short !== null) text = replaceFirst(text, short, "");
  }
  return trim(text);
}

function reference(url: string): MediaDelivery {
  return { kind: "reference", value: { reference: url } };
}

function count(root: JsonValue, key: string): number {
  const value = unsignedOf(member(root, key)) ?? 0n;
  if (value > MAX_SAFE_INTEGER) {
    throw new Error("JSON integers must fit JavaScript's exact integer range");
  }
  return Number(value);
}

function size(item: JsonValue, key: string): number {
  const value = unsignedOf(member(member(item, "original_info"), key));
  return value !== null && value <= MAX_U32 ? Number(value) : 0;
}

function mediaOf(root: JsonValue): TweetMedia[] {
  return arrayOf(member(root, "mediaDetails")).flatMap((item) => {
    const url = stringOf(item, "media_url_https");
    if (url === null) return [];
    const width = size(item, "width");
    const height = size(item, "height");
    return [
      {
        kind: "image" as const,
        delivery: reference(url),
        alt: stringOf(item, "ext_alt_text"),
        dimensions: width > 0 && height > 0 ? { width, height } : null,
        poster: null,
      },
    ];
  });
}

function failed(message: string): TweetState {
  return { state: "unavailable", value: { reason: { kind: "failed", value: { message } } } };
}

const MISSING: TweetState = { state: "unavailable", value: { reason: { kind: "missing" } } };

export function interpretTweetResult(id: string, json: string): TweetState {
  let root: JsonValue;
  try {
    root = parseJson(json);
  } catch (error) {
    if (error instanceof JsonSyntaxError)
      return failed(`Invalid tweet result JSON: ${error.message}`);
    throw error;
  }
  const user = member(root, "user");
  if (!isObject(user)) return MISSING;
  if (member(root, "__typename") === "TweetTombstone") return MISSING;
  const name = stringOf(user, "name");
  const handle = stringOf(user, "screen_name");
  if (name === null || handle === null) return failed("Tweet result has no author name or handle");
  const createdAt = stringOf(root, "created_at");
  if (createdAt === null) return failed("Tweet result has no created_at");
  const avatar = stringOf(user, "profile_image_url_https");
  const counts: TweetCounts = {
    replies: count(root, "conversation_count"),
    reposts: null,
    likes: count(root, "favorite_count"),
    quotes: null,
    views: null,
    bookmarks: null,
  };
  return {
    state: "available",
    value: {
      id: stringOf(root, "id_str") ?? wellFormed(id),
      author: {
        name,
        handle,
        profileHref: `https://x.com/${handle}`,
        avatar: avatar === null ? null : reference(avatar),
      },
      text: tweetText(root),
      createdAt: { kind: "original", value: createdAt },
      counts,
      links: [],
      media: mediaOf(root),
    },
  };
}
