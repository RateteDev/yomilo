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
<br/>

# Yomilo

AIエージェントの出力や記事を、読みやすく描ける文書にする部品です。
描画の出力先の1つとして、HTMLへの描画を同梱しています。
書きかけの原稿でも、確定した要素から順に描けます。

> [!NOTE]
> 自分のプロジェクトから使うために公開しています。APIは予告なく変わります。

- 🧱 乱れた要素だけを取り分け、残りは描き続ける
- ⚡ 生成途中の原稿を、確定した要素から順に表示する
- 🧩 記法と規則をプラグインとして選び、自分で足せる
- 🎨 本文のHTMLとテーマを分けて配る
- 🦀 Rustの中核をWASMで、Node・Bun・Workers・ブラウザへ

## 例

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/example-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/example-light.png">
    <img src="assets/example-light.png" alt="左に厳格Markdownの原稿、右に描画結果。取り消し線の1行だけが原文のまま取り分けられ、ほかは整って描かれている" width="860">
  </picture>
</p>

## 仕組み

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/how-it-works-light.svg">
    <img src="assets/how-it-works-light.svg" alt="原稿を判定し、描画準備を経て、描画でHTMLになる流れ" width="860">
  </picture>
</p>

## インストール

パッケージは[GitHub Releases](https://github.com/RateteDev/yomilo/releases)のtarballで配っています。

```sh
# 中核のWASM・入口・記法・HTMLの描画部を導入する（版はReleasesの最新に合わせる。例はv0.2.0）
base=https://github.com/RateteDev/yomilo/releases/download/v0.2.0
bun add $base/yomilo-wasm-0.2.0.tgz $base/yomilo-core-0.2.0.tgz \
  $base/yomilo-directives-0.2.0.tgz $base/yomilo-html-0.2.0.tgz
# 最小テーマのCSSを使うときに導入する
bun add $base/yomilo-theme-0.2.0.tgz
```

## 使い方

```ts
import { createYomilo } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { calloutHtml } from "@yomilo/html/directives/callout";
import { createHtmlRenderer } from "@yomilo/html/engine";
import * as engine from "@yomilo/wasm";

const yomilo = createYomilo({ engine, directives: [callout], rules: [] });
const toHtml = createHtmlRenderer(yomilo, { callout: calloutHtml });

const source = await Bun.file("article.md").text();
// 判定
const { segments, problems } = yomilo.check(source);
// 描画準備（取得結果が空の既定の入力）
const inputs = engine.defaultPreparationInputs();
// 描画
const { html, title, diagnostics } = toHtml(segments.map((s) => engine.prepareSegment(s, inputs)));
```

記法は`@yomilo/directives`の`callout`・`code-group`・`svg`・`image`・`video`・`url-card`・`tweet-card`から、使うものだけを選びます。
1つのページに本文を複数並べるときは、`yomilo.check(source, { idPrefix: "p1-" })`のように本文ごとの接頭辞を渡すと、HTMLのidが重複しません。

`@yomilo/html`はTypeScriptのソースで配るため、BunやバンドラーなどTypeScriptを扱える環境で使います。
WorkersとブラウザでのWASMの読み込みは[別の文書](docs/WorkersとブラウザでのWASM.md)にあります。

## 記法と規則を足す

同梱の記法と同じ形で、自分の記法と規則を書けます。

```ts
import { defineDirective, defineRule } from "@yomilo/core";

const youtube = defineDirective({
  name: "youtube",
  content: "none",
  attributes: {
    id: { type: "string", required: true },
    title: { type: "string", required: true },
  },
  check: ({ attributes }, report) => {
    if (!/^[\w-]{11}$/.test(attributes.id)) report("id", "id must be 11 characters");
  },
});

const singleTitle = defineRule({
  name: "single-title",
  body: ({ segments }, report) => {
    const titles = segments.filter(
      (s) => s.content.kind === "block" && s.content.value.kind === "heading" && s.content.value.value.level === "h1",
    );
    for (const extra of titles.slice(1)) report(extra, "A body can have only one # title");
  },
});

const yomilo = createYomilo({ engine, directives: [callout, youtube], rules: [singleTitle] });
```

`check`や規則が報告したセグメントは、拒否されたセグメントとして原文のまま描かれ、`problems`に行と列が返ります。
HTMLの描画は`createHtmlRenderer`へ記法ごとに渡し、並べた記法の描画が欠けると型の誤りになります。

## テーマ

`@yomilo/theme/minimal.css`を本文のHTMLへ当てると、ライトとダークで読みやすく表示されます。

## 記法

- 厳格なMarkdown（見出し・段落・リスト・引用・表・コードなど）を使えます。
- 吹き出し・コードの切替・図・画像・動画・リンクカードなどは、並べたプラグインのディレクティブで書きます。
- 脚注・取り消し線・タスクリスト・生のHTMLを含む要素は、拒否されたセグメントとして原文と診断が返ります。

## ライセンス

[MIT License](LICENSE)
