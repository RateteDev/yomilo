import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type CacheMode = "off" | "use" | "refresh";

export interface FetchCacheOptions {
  readonly cache?: CacheMode;
  readonly cacheDir?: string;
}

export const FETCH_TIMEOUT_MS = 8_000;

function cacheFile(options: FetchCacheOptions, kind: string, key: string): string {
  const root =
    options.cacheDir ?? join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "yomilo");
  const name = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return join(root, kind, `${name}.json`);
}

export function readCache(options: FetchCacheOptions, kind: string, key: string): string | null {
  if ((options.cache ?? "off") !== "use") return null;
  const file = cacheFile(options, kind, key);
  return existsSync(file) ? readFileSync(file, "utf-8") : null;
}

export function writeCache(
  options: FetchCacheOptions,
  kind: string,
  key: string,
  value: string,
): void {
  if ((options.cache ?? "off") === "off") return;
  const file = cacheFile(options, kind, key);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, value);
}
