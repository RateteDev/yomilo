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

> [!NOTE]
> 自分のプロジェクトから使うために公開しています。APIは予告なく変わります。

- 🧱 乱れた要素だけを取り分け、残りは描き続ける
- 🩹 直し方がはっきりしている誤りは、指摘と一緒に直せる
- 🧩 記法と規則をプラグインとして選び、自分で足せる
- 🎨 本文のHTMLとテーマを分けて配る
- 🔷 TypeScriptだけで書かれ、ビルド済みのバイナリを持たない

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
# 入口・記法・HTMLの描画部を導入する（versionはReleasesの最新に合わせる。例はv0.6.0）
base=https://github.com/RateteDev/yomilo/releases/download/v0.6.0
bun add $base/yomilo-core-0.6.0.tgz $base/yomilo-directives-0.6.0.tgz \
  $base/yomilo-html-0.6.0.tgz
# コードに色を付けるときに導入する
bun add $base/yomilo-highlight-0.6.0.tgz
# 同梱の規則を使うときに導入する
bun add $base/yomilo-rules-0.6.0.tgz
# 最小テーマのCSSを使うときに導入する
bun add $base/yomilo-theme-0.6.0.tgz
```

## 使い方

```ts
import { createYomilo, formatProblems } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { image } from "@yomilo/directives/image";
import { highlight } from "@yomilo/highlight";
import { calloutHtml } from "@yomilo/html/directives/callout";
import { imageHtml } from "@yomilo/html/directives/image";
import { createHtmlRenderer } from "@yomilo/html";

const yomilo = createYomilo({ directives: [callout, image], rules: [] });
const toHtml = createHtmlRenderer(yomilo, { callout: calloutHtml, image: imageHtml });

const original = await Bun.file("article.md").text();
// 直し方がはっきりしている誤りを直してから判定
const { source, segments, problems, fixes } = yomilo.check(original, { fix: "safe" });
// 描画準備
const ready = await yomilo.prepare(segments, {
  image: (src) => ({ type: "reference", reference: src }),
  highlight,
});
// 描画
const { html, title, headings, frontmatter } = toHtml(ready);
// 指摘を文字にして表示
if (problems.length > 0) console.error(formatProblems("article.md", problems));
```

記法は`@yomilo/directives`の`callout`・`code-group`・`fold`・`svg`・`image`・`video`・`url-card`・`tweet-card`から、使うものだけを選びます。
`image`・`video`・`url-card`・`tweet-card`は描画準備で外部の値を使うため、`prepare`へ取得の手段（`image`・`video`・`page`・`tweet`）を渡します。並べた記法が求める手段が欠けると型の誤りになります。
ページとポストを取りに行く手段は、サーバーで使う`@yomilo/directives/url-card/fetch`の`fetchPage`と`@yomilo/directives/tweet-card/fetch`の`fetchTweet`を同梱しています。`@yomilo/html`は描くことだけを受け持ち、ブラウザでも使えます。
コードの色付けは`@yomilo/highlight`の`highlight`を`prepare`へ渡すと行われます。渡さなければ、コードは色を付けずに描きます。
規則は`@yomilo/rules`の`blank-lines`（余分な空行と末尾の改行）・`cjk-spacing`（日本語と英字の間の空白）・`code-language`（コードの言語名を必須にする）・`svg-colors`（SVGの色をテーマに任せる）から選べます。
段落の中の改行は、そのまま改行として描きます。同じ行に描きたい文は1行で書き、段落は空行で分けます。
`check`は`fix`を渡さなければ指摘だけを返し、`source`は渡した原稿のまま、`fixes`は空になります。
`fix: "safe"`を渡すと、記法の少しの誤り（`* `の箇条書き、チルダのコードフェンス、ハードブレークなど）と、プラグインが直し方を添えた指摘を直してから判定します。`fix: "unsafe"`は、書いた情報を捨てるなど意味が変わりうる直し（コードグループの外のコードのメタ情報の削除など）も行います。
`segments`と`problems`の位置は、同じ結果の`source`を指します。セグメントは`type`で`frontmatter`・`block`・`rejected`に分かれ、`block`は見出しや段落などの要素を`node`に持ちます。位置の`offset`と`column`はJavaScriptの文字列の添字と同じくUTF-16の単位で数えるため、`source.slice(span.start.offset, span.end.offset)`で範囲の原文が取れます。`fixes`には直したものが1件ずつ、直す前と後の文字列とともに入ります。直さなかった指摘のうち直せるものは、`problems`の`fix`に直し方が入ります。
1つのページに本文を複数並べるときは、`yomilo.check(source, { idPrefix: "p1-" })`のように本文ごとの接頭辞を渡すと、HTMLのidが重複しません。

各パッケージはTypeScriptのソースで配るため、BunやバンドラーなどTypeScriptを扱える環境で使います。

## 記法と規則を足す

同梱の記法と同じ形で、自分の記法と規則を書けます。

```ts
import { defineDirective, defineRule, headingLevel } from "@yomilo/core";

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
    const titles = segments.filter((s) => headingLevel(s) === "h1");
    for (const extra of titles.slice(1)) report(extra, "A body can have only one # title");
  },
});

const yomilo = createYomilo({ directives: [callout, youtube], rules: [singleTitle] });
```

`prepare`を持たせると、描画準備で外部の値を取ってきて、HTMLの描画に渡せます。取得の手段は使う側が`yomilo.prepare`へ渡します。

```ts
import { defineDirective, type PrepareContext } from "@yomilo/core";

const githubRepo = defineDirective({
  name: "github-repo",
  content: "none",
  attributes: { repo: { type: "string", required: true } },
  prepare: async ({ attributes }, { host }: PrepareContext<{ fetch: typeof fetch }>) => {
    const response = await host.fetch(`https://api.github.com/repos/${attributes.repo}`);
    const { stargazers_count } = await response.json();
    return { stars: stargazers_count as number };
  },
});
```

`check`や規則が報告したセグメントは、拒否されたセグメントとして原文のまま描かれ、`problems`に行と列が返ります。
直し方がはっきりしているときは、報告に直し方を添えると`check`の`fix`で直されます。ディレクティブは`report("type", "…", { value: "warning" })`のように直した属性の値を、規則は`report(segment, "…", { span, text })`のように置き換える範囲と文字列を添えます。意味が変わりうる直しには`unsafe: true`を付けます。
HTMLの描画は`createHtmlRenderer`へ記法ごとに渡し、並べた記法の描画が欠けると型の誤りになります。
ポストのカードは日時を表示する時間帯が要るため、`tweetCardHtml({ timeZone: "Asia/Tokyo" })`のように渡します。
`frontmatter`は`{ format, value }`の形で原文のまま返るので、YAMLやTOMLとして読むのは使う側です。

## テーマ

`@yomilo/theme/minimal.css`を本文のHTMLへ当てると、ライトとダークで読みやすく表示されます。

## 記法

- 厳格なMarkdown（見出し・段落・リスト・引用・表・コードなど）を使えます。
- 吹き出し・コードの切替・折りたたみ・図・画像・動画・リンクカードなどは、並べたプラグインのディレクティブで書きます。
- 脚注・取り消し線・タスクリスト・生のHTMLを含む要素は、拒否されたセグメントとして原文と診断が返ります。

## ライセンス

[MIT License](LICENSE)
