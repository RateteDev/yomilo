<p align="center">
  <br>
  <br>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.svg">
    <img src="assets/logo-light.svg" alt="Yomilo のロゴ" width="320">
  </picture>
  <br>
</p>
<p align="center">
  <a href="https://github.com/RateteDev/yomilo/releases/latest"><img src="https://img.shields.io/github/v/release/RateteDev/yomilo?label=release&color=0969DA" alt="最新のリリース"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2EA44F" alt="ライセンス: MIT"></a>
</p>
<p align="center">
  日本語 ・ <a href="docs/readme/README.en.md">English</a>
</p>
<br/>

# Yomilo

Markdownを検証して構造化し、安全なHTMLへ変換するTypeScriptライブラリです。
標準では普通のMarkdownを広く受け入れ、禁止したい書き方だけを利用側がルールとして足します。

- 🩹 自動修正できる記法ミスは `check` で安全に直し、残った指摘は `problems` で書き直しを促せる
- 🧱 指摘が残ったまま出力したい場合も、問題のある要素だけを `rejected` として隔離し残りの要素はそのまま描画できる
- 🧩 独自記法や検証ルールをプラグインとして選び、型安全に拡張できる
- 🇯🇵 `**重要。**続き` のように、標準のMarkdownでは太字にならない日本語の強調も正しく読み取る
- 🎨 本文HTMLの生成と `@yomilo/theme` のCSSを分けて利用できる
- 🔷 TypeScriptのみで書かれており、ネイティブバイナリへの依存がない

TypeScriptソースで配布しているため、Bunやバンドラー環境で利用します。

## 例

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/example-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/example-light.png">
    <img src="assets/example-light.png" alt="左にMarkdownの原稿、右にHTML変換結果。登録していないディレクティブの1行だけが rejected として隔離され、見出し・吹き出し・タブ付きコードブロックがテーマ適用済みで描画されている" width="860">
  </picture>
</p>

## 仕組み

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/how-it-works-light.svg">
    <img src="assets/how-it-works-light.svg" alt="原稿 (Markdown) を @yomilo/core の check と prepare で検証・外部データ解決し、@yomilo/html の createHtmlRenderer / toHtml で HTML に変換する流れ" width="860">
  </picture>
</p>

## インストール

パッケージは[GitHub Releases](https://github.com/RateteDev/yomilo/releases)のtarballで配布しています。

```sh
# 最新リリースのコア・ディレクティブ・HTMLレンダラーを導入する
v=$(curl -fsSL https://api.github.com/repos/RateteDev/yomilo/releases/latest | bun -e 'console.log((await Bun.stdin.json()).tag_name.slice(1))')
base="https://github.com/RateteDev/yomilo/releases/download/v$v"
bun add "$base/yomilo-core-$v.tgz" "$base/yomilo-directives-$v.tgz" "$base/yomilo-html-$v.tgz"
# シンタックスハイライトを使うときに追加する
bun add "$base/yomilo-highlight-$v.tgz"
# 同梱の検証ルールを使うときに追加する
bun add "$base/yomilo-rules-$v.tgz"
# 最小テーマのCSSを使うときに追加する
bun add "$base/yomilo-theme-$v.tgz"
```

## 使い方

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

`yomilo.prepare` と `createHtmlRenderer` は選択したディレクティブに応じて必要なリゾルバとHTMLレンダラーを型レベルで要求します。

| パッケージ | 役割 |
|---|---|
| `@yomilo/core` | Markdownの解析・検証・自動修正・`prepare`・独自定義API |
| `@yomilo/directives` | `callout` や `code-group` やカード類などの組み込みディレクティブ |
| `@yomilo/html` | 検証済みセグメントからの本文HTML生成（ブラウザでも利用可能） |
| `@yomilo/highlight` | `prepare` へ渡すシンタックスハイライト関数 `highlight` |
| `@yomilo/rules` | 見出しの深さ・裸のURL・表記・空行・和欧スペースなどを検査するルールと、書き方の揺れを防ぐセット `strict` |
| `@yomilo/theme` | ライトとダークに対応した本文用CSS（`minimal.css`） |

自動修正のモード（`fix`）・UTF-16文字添字の `offset`・`defineDirective`・`defineRule`・`prepare` の詳細は[詳細ガイド](docs/guide.md)にまとめています。

## 注意点

- 脚注・参照リンク・登録していないディレクティブ・安全でないリンクは、`rejected` セグメントとして原文と診断を返します。
- 生HTMLはHTMLとして出力せず、書かれた文字のまま表示します。
- 段落内の改行はそのまま `<br>` として出力します。
- パッケージはTypeScriptソースのまま配布しているため、BunやTypeScript対応バンドラーが必要です。
- 個人プロジェクト向けに公開しているため、安定版より前は破壊的変更が入ることがあります。

## ライセンス

[MIT License](LICENSE)
