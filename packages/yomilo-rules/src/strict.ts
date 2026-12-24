import type { RulePlugin } from "@yomilo/core";
import { blankLines } from "./blank-lines.ts";
import { codeLanguage } from "./code-language.ts";
import { markdownStyle } from "./markdown-style.ts";
import { noBareUrl } from "./no-bare-url.ts";
import { noBrokenLink } from "./no-broken-link.ts";
import { noHtml } from "./no-html.ts";
import { noUnclosedFence } from "./no-unclosed-fence.ts";
import { noUnevenTable } from "./no-uneven-table.ts";
import { noUnpairedMarks } from "./no-unpaired-marks.ts";

export const strict: readonly RulePlugin[] = [
  blankLines,
  codeLanguage,
  markdownStyle,
  noBareUrl,
  noBrokenLink,
  noHtml,
  noUnclosedFence,
  noUnevenTable,
  noUnpairedMarks,
];
