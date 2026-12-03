import { homedir } from "node:os";
import { join } from "node:path";

export type CacheMode = "off" | "use" | "refresh";

export interface FetchCacheOptions {
  cache?: CacheMode;
  cacheDir?: string;
}

export function cacheDir(options: FetchCacheOptions, kind: string): string {
  const root =
    options.cacheDir ?? join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "yomilo");
  return join(root, kind);
}
