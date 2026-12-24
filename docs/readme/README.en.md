<p align="center">
  <br>
  <br>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="../../assets/logo-light.svg">
    <img src="../../assets/logo-light.svg" alt="Yomilo logo" width="320">
  </picture>
  <br>
</p>
<p align="center">
  <a href="https://github.com/RateteDev/yomilo/releases/latest"><img src="https://img.shields.io/github/v/release/RateteDev/yomilo?label=release&color=0969DA" alt="Latest release"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-2EA44F" alt="License: MIT"></a>
</p>
<p align="center">
  <a href="../../README.md">日本語</a> ・ English
</p>
<br/>

# Yomilo

Validate and structure Markdown into safe HTML with TypeScript.
Ordinary Markdown is accepted by default, and each project adds rules only for the spellings it wants to refuse.

- 🩹 Fixes mechanical syntax mistakes safely through `check` and reports remaining `problems` so writers can revise them
- 🧱 When rendering with unresolved issues, isolates only the invalid blocks as `rejected` segments while keeping surrounding blocks rendered
- 🧩 Picks and extends custom directives and rules with end-to-end type checking
- 🇯🇵 Reads emphasis next to Japanese punctuation, such as `**重要。**続き`, which standard Markdown leaves as literal `**`
- 🎨 Separates body HTML rendering from `@yomilo/theme` CSS styling
- 🔷 Written purely in TypeScript with zero native binary dependencies

Distributed as TypeScript source for Bun and TypeScript-capable bundlers.

## Example

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/example-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="../../assets/example-light.png">
    <img src="../../assets/example-light.png" alt="Markdown input on the left and rendered HTML output on the right, showing an undeclared directive isolated as rejected while the heading, callout, and tabbed code group render cleanly" width="860">
  </picture>
</p>

## How It Works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/how-it-works-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="../../assets/how-it-works-light.svg">
    <img src="../../assets/how-it-works-light.svg" alt="Pipeline from Markdown source through @yomilo/core check and prepare to @yomilo/html createHtmlRenderer / toHtml, isolating rejected lines and applying external resolvers and @yomilo/theme" width="860">
  </picture>
</p>

## Installation

Packages are distributed as tarballs via [GitHub Releases](https://github.com/RateteDev/yomilo/releases).

```sh
# Install core, directives, and the HTML renderer from the latest release
v=$(curl -fsSL https://api.github.com/repos/RateteDev/yomilo/releases/latest | bun -e 'console.log((await Bun.stdin.json()).tag_name.slice(1))')
base="https://github.com/RateteDev/yomilo/releases/download/v$v"
bun add "$base/yomilo-core-$v.tgz" "$base/yomilo-directives-$v.tgz" "$base/yomilo-html-$v.tgz"
# Add syntax highlighting support
bun add "$base/yomilo-highlight-$v.tgz"
# Add built-in validation and auto-fix rules
bun add "$base/yomilo-rules-$v.tgz"
# Add the minimal light/dark theme stylesheet
bun add "$base/yomilo-theme-$v.tgz"
```

## Usage

```ts
import { createYomilo, formatProblems } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { image } from "@yomilo/directives/image";
import { highlight } from "@yomilo/highlight";
import { createHtmlRenderer } from "@yomilo/html";
import { calloutHtml } from "@yomilo/html/directives/callout";
import { imageHtml } from "@yomilo/html/directives/image";

const yomilo = createYomilo({ directives: [callout, image], rules: [] });
const toHtml = createHtmlRenderer(yomilo, { callout: calloutHtml, image: imageHtml });

const original = await Bun.file("article.md").text();
const { source, segments, problems, fixes } = yomilo.check(original, { fix: "safe" });
if (problems.length > 0) {
  console.error(formatProblems("article.md", problems));
  process.exit(1);
}

const ready = await yomilo.prepare(segments, {
  image: (src) => ({ type: "reference", reference: src }),
  highlight,
});
const { html, title, headings, frontmatter } = toHtml(ready);
```

Both `yomilo.prepare` and `createHtmlRenderer` statically require resolvers and HTML renderers matching the directives passed to `createYomilo`.

| Package | Role |
|---|---|
| `@yomilo/core` | Markdown parser, validator, auto-fixer, `prepare`, and plugin APIs |
| `@yomilo/directives` | Built-in directives (`callout`, `code-group`, `fold`, `svg`, media, cards) |
| `@yomilo/html` | Pure HTML renderer for prepared segments (browser-compatible) |
| `@yomilo/highlight` | Syntax highlighting resolver `highlight` for `prepare` |
| `@yomilo/rules` | Built-in rules for heading levels, bare URLs, spelling, blank lines and more, plus the `strict` set that keeps one spelling |
| `@yomilo/theme` | Minimal light/dark CSS stylesheet (`minimal.css`) |

See the [Detailed Guide](../guide.md) (Japanese) for auto-fix modes (`fix`), UTF-16 `offset` spans, `defineDirective`, `defineRule`, and `prepare`.

## Caveats

- Footnotes, reference links, undeclared directives, and unsafe links become `rejected` segments with diagnostics.
- Raw HTML is never emitted as HTML; it is shown as the characters that were written.
- Soft line breaks inside paragraphs are preserved as `<br>` elements.
- Packages are shipped as raw TypeScript source and require Bun or a TypeScript-capable bundler.
- Published primarily for personal downstream projects; breaking changes may occur prior to v1.0.

## License

[MIT License](../../LICENSE)
