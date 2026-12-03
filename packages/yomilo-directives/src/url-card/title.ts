import { decodeEntities } from "../entities.ts";
import { trim } from "../text.ts";

const OG_TITLE = /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']*?)["']/iu;
const OG_TITLE_CONTENT_FIRST =
  /<meta[^>]+content=["']([^"']*?)["'][^>]+(?:property|name)=["']og:title["']/iu;
const TITLE = /<title[^>]*>([^<]*)<\/title>/iu;

export function interpretPageTitle(html: string): string | null {
  const meta = OG_TITLE.exec(html) ?? OG_TITLE_CONTENT_FIRST.exec(html);
  if (meta !== null) return decodeEntities(meta[1] as string);
  const title = TITLE.exec(html);
  if (title === null) return null;
  const trimmed = trim(title[1] as string);
  return trimmed === "" ? null : decodeEntities(trimmed);
}
