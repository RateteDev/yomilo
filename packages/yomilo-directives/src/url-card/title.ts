import { decodeEntities } from "../entities.ts";
import { trim, wellFormed } from "../text.ts";

const OG_TITLE = /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']*?)["']/iu;
const OG_TITLE_CONTENT_FIRST =
  /<meta[^>]+content=["']([^"']*?)["'][^>]+(?:property|name)=["']og:title["']/iu;
const TITLE = /<title[^>]*>([^<]*)<\/title>/iu;

export function interpretPageTitle(html: string): string | null {
  const text = wellFormed(html);
  const meta = OG_TITLE.exec(text) ?? OG_TITLE_CONTENT_FIRST.exec(text);
  if (meta !== null) return decodeEntities(meta[1] as string);
  const title = TITLE.exec(text);
  if (title === null) return null;
  const trimmed = trim(title[1] as string);
  return trimmed === "" ? null : decodeEntities(trimmed);
}
