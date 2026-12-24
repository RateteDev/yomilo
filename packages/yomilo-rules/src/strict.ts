import type { RulePlugin } from "@yomilo/core";
import { noBareUrl } from "./no-bare-url.ts";
import { noBrokenLink } from "./no-broken-link.ts";
import { noHtml } from "./no-html.ts";
import { noInlineDirective } from "./no-inline-directive.ts";
import { noUnclosedFence } from "./no-unclosed-fence.ts";
import { noUnevenTable } from "./no-uneven-table.ts";
import { noUnpairedMarks } from "./no-unpaired-marks.ts";
import { requireCodeLanguage } from "./require-code-language.ts";
import { unifyBlankLines } from "./unify-blank-lines.ts";
import { unifyMarkdownStyle } from "./unify-markdown-style.ts";

export const strict: readonly RulePlugin[] = [
  unifyBlankLines,
  unifyMarkdownStyle,
  noBareUrl,
  noBrokenLink,
  noHtml,
  noInlineDirective,
  noUnclosedFence,
  noUnevenTable,
  noUnpairedMarks,
  requireCodeLanguage,
];
