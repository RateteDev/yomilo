import { FETCH_TIMEOUT_MS, type FetchCacheOptions, readCache, writeCache } from "../fetch-cache.ts";
import { interpretTweetResult } from "./interpret.ts";
import type { TweetState } from "./state.ts";

export type { CacheMode, FetchCacheOptions } from "../fetch-cache.ts";
export { interpretTweetResult } from "./interpret.ts";

const SYNDICATION_URL = "https://cdn.syndication.twimg.com/tweet-result";
const FEATURES = [
  "tfw_timeline_list:",
  "tfw_follower_count_sunset:true",
  "tfw_tweet_edit_backend:on",
  "tfw_refsrc_session:on",
  "tfw_fosnr_soft_interventions_enabled:on",
  "tfw_show_birdwatch_pivots_enabled:on",
  "tfw_show_business_verified_badge:on",
  "tfw_duplicate_scribes_to_settings:on",
  "tfw_use_profile_image_shape_enabled:on",
  "tfw_show_blue_verified_badge:on",
  "tfw_legacy_timeline_sunset:true",
  "tfw_show_gov_verified_badge:on",
  "tfw_show_business_affiliate_badge:on",
  "tfw_tweet_edit_frontend:on",
].join(";");

const CACHE_KIND = "tweet-result";
const TWEET_URL = /^https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/;

function token(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

function unavailable(message: string): TweetState {
  return { state: "unavailable", value: { reason: { kind: "failed", value: { message } } } };
}

async function tweetResult(id: string, options: FetchCacheOptions): Promise<string | TweetState> {
  const cached = readCache(options, CACHE_KIND, id);
  if (cached !== null) return cached;
  const url = new URL(SYNDICATION_URL);
  url.searchParams.set("id", id);
  url.searchParams.set("lang", "ja");
  url.searchParams.set("features", FEATURES);
  url.searchParams.set("token", token(id));
  const response = await fetch(url.href, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": "bot" },
  });
  if (response.status === 404) {
    return { state: "unavailable", value: { reason: { kind: "missing" } } };
  }
  if (!response.ok) return unavailable(`HTTP ${response.status}`);
  const text = await response.text();
  writeCache(options, CACHE_KIND, id, text);
  return text;
}

export async function fetchTweet(
  href: string,
  options: FetchCacheOptions = {},
): Promise<TweetState> {
  const id = TWEET_URL.exec(href)?.[1];
  if (id === undefined) return unavailable(`${href} is not a post URL`);
  try {
    const result = await tweetResult(id, options);
    return typeof result === "string" ? interpretTweetResult(id, result) : result;
  } catch (error) {
    return unavailable(String(error));
  }
}
