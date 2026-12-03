import { FETCH_TIMEOUT_MS, type FetchCacheOptions, readCache, writeCache } from "../fetch-cache.ts";
import type { FetchedMedia, MediaDelivery } from "../media.ts";
import type { PageFetch } from "./page.ts";
import { interpretPageTitle } from "./title.ts";

export type { CacheMode, FetchCacheOptions } from "../fetch-cache.ts";
export { interpretPageTitle } from "./title.ts";

export interface FetchPageOptions extends FetchCacheOptions {
  readonly deliver: (icon: FetchedMedia) => MediaDelivery;
}

interface PageData {
  readonly title: string | null;
  readonly icon: FetchedMedia | null;
}

const CACHE_KIND = "url-card-page";
const ICON_SIZE = 64;

async function fetchTitle(url: string): Promise<string | null> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": "bot" },
  });
  return response.ok ? interpretPageTitle(await response.text()) : null;
}

async function fetchIcon(url: string): Promise<FetchedMedia | null> {
  const { hostname } = new URL(url);
  const iconUrl = `https://www.google.com/s2/favicons?sz=${ICON_SIZE}&domain=${encodeURIComponent(hostname)}`;
  const response = await fetch(iconUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) return null;
  const mediaType = response.headers.get("content-type")?.split(";")[0] ?? "image/png";
  const bytes = Buffer.from(await response.arrayBuffer()).toString("base64");
  return { url: iconUrl, mediaType, bytes };
}

async function pageData(url: string, options: FetchCacheOptions): Promise<PageData> {
  const cached = readCache(options, CACHE_KIND, url);
  if (cached !== null) return JSON.parse(cached) as PageData;
  const [title, icon] = await Promise.all([fetchTitle(url), fetchIcon(url)]);
  const data: PageData = { title, icon };
  writeCache(options, CACHE_KIND, url, JSON.stringify(data));
  return data;
}

export async function fetchPage(url: string, options: FetchPageOptions): Promise<PageFetch> {
  let data: PageData;
  try {
    data = await pageData(url, options);
  } catch (error) {
    const failed = { state: "failed" as const, value: { message: String(error) } };
    return { title: failed, icon: failed };
  }
  return {
    title: data.title === null ? { state: "missing" } : { state: "available", value: data.title },
    icon:
      data.icon === null
        ? { state: "missing" }
        : { state: "available", value: options.deliver(data.icon) },
  };
}
