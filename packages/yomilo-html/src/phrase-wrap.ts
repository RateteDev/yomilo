import { loadDefaultJapaneseParser } from "budoux";

const parser = loadDefaultJapaneseParser();

const ZERO_WIDTH_SPACE = "\u200b";

export function phraseWrap(text: string): string {
  return parser.parse(text.replaceAll(ZERO_WIDTH_SPACE, "")).join(ZERO_WIDTH_SPACE);
}
