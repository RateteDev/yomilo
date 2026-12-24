# Yomilo 詳細ガイド

`check` の自動修正やUTF-16文字添字・プラグイン定義・組み込みモジュールなどの仕様をまとめます。

## 自動修正とチェックオプション

`yomilo.check(source, options)` には `fix` と `idPrefix` を渡せます。

| オプション | 値 / 既定値 | 動作 |
|---|---|---|
| `fix` | 未指定（既定） | 指摘のみを返し、`source` は変更せず `fixes` は空配列になる |
| `fix` | `"safe"` | `unsafe` の付かないルールとディレクティブの修正を適用する |
| `fix` | `"unsafe"` | `unsafe` の付いた、意味が変わり得る修正も適用する |
| `idPrefix` | `string`（既定 `""`） | 見出し・コード・テーブル・ディレクティブのHTML IDへ接頭辞を付与する |

基本の使い方は、`check` の結果に `problems` が残っていればそこで止めて書き直しを促し、問題がなくなってから `prepare` と HTML 描画へ進む流れです。
一方で、エラーが残っていてもプレビューや表示を止めたくない場合は、そのまま `segments` を描画へ渡すこともでき、問題のある要素だけが `rejected` セグメントとして原文のまま隔離されます。

1つのページへ複数の記事本文を並べる場合は、`yomilo.check(source, { idPrefix: "p1-" })` のように本文ごとの接頭辞を指定してIDの衝突を防ぎます。
`fixes` には適用された修正が `before` と `after` の文字列とともに記録されます。
適用されなかったものの修正可能な指摘には `problems` の各要素の `fix` に修正案が入ります。

## 受け入れる Markdown とリンク

標準では、h1からh6までの見出し・裸のURL・取り消し線・タスクリスト・各種の箇条書きや番号・引用内の見出しや表・列数の揃わない表を受け入れます。

- 裸のURLはリンクになり、直後の日本語の句読点や括弧は含みません。
- `**重要。**続き` のように、日本語の句読点や括弧の直後で閉じる強調も読み取ります。CommonMarkにはない拡張なので、GitHubなどでは `**` が文字のまま表示されます。
- 対にならない `**` と `` ` `` は、文字のまま表示します。
- 閉じていないコードフェンスは、末尾までをコードとして読み取ります。
- 生HTMLはHTMLとして出力せず、文字のまま表示します。
- 見出しIDと目次は、本文直下のh2とh3だけに付きます。

次の書き方は常に `rejected` になります。

- 脚注・参照リンク
- 登録していない・閉じていない・入れ子や字下げのある・前後に空行のないディレクティブ
- 属性やコードブロックの組が宣言と合わないディレクティブ
- 64段を超える入れ子を含む要素
- 安全でないリンク

リンクで使えるスキームは `http`・`https`・`mailto` と相対参照です。
ほかのスキームは `createYomilo({ directives, rules, linkSchemes: ["tel", "vscode"] })` のように足します。
`linkSchemes` は `![説明](URL)` の画像と共通です。画像のために `data` を足すと、リンクでも使えるようになります。
`javascript` は、原稿のどのリンクからでもページの権限でコードが動くため指定できません。
ブックマークレットの配布などで必要なときは、独自のディレクティブとして描きます。

## セグメントと UTF-16 オフセット

`check` が返す `segments` と `problems` の位置は同一結果の `source` を指します。
セグメントは `type` により3種類へ分かれます。

- `frontmatter`: 文書先頭のFrontmatter（`format` と `value` を保持）
- `block`: 構造化されたMarkdown要素またはディレクティブ（`node` に本体を保持）
- `rejected`: 規約外またはチェックエラーにより隔離された要素（`source` に原文・`diagnostics` に診断一覧を保持）

位置情報の `SourcePoint`（`offset`・`line`・`column`）はJavaScript文字列の添字と同じUTF-16コード単位で数えます。
`source.slice(span.start.offset, span.end.offset)` または `spanText(source, span)` で範囲の原文をそのまま切り出せます。
`sourceSpan(source, start, end)` は範囲外・逆順・整数以外・サロゲートペア分断を `RangeError` で拒否します。

## 組み込みディレクティブとルール

### ディレクティブ (`@yomilo/directives`)

使用するディレクティブだけを配列へ並べて `createYomilo` へ渡します。

| サブパス | エクスポート | 内容種別 | `prepare` で必要なリゾルバ |
|---|---|---|---|
| `@yomilo/directives/callout` | `callout` | `markdown` | 不要 |
| `@yomilo/directives/code-group` | `codeGroup` | `code-entries` | 不要 |
| `@yomilo/directives/fold` | `fold` | `markdown` | 不要 |
| `@yomilo/directives/svg` | `svg` | `text` | 不要（SVG検査とID接頭辞化を実行） |
| `@yomilo/directives/image` | `image` | `none` | `image(src)` |
| `@yomilo/directives/video` | `video` | `none` | `video(src)` |
| `@yomilo/directives/url-card` | `urlCard` | `none` | `page(href)` |
| `@yomilo/directives/tweet-card` | `tweetCard` | `none` | `tweet(href)` |

`url-card` と `tweet-card` をサーバー側で取得する際は `@yomilo/directives/url-card/fetch` の `fetchPage` と `@yomilo/directives/tweet-card/fetch` の `fetchTweet` を利用できます。
`@yomilo/html` は描画のみを担当するためブラウザ側でもそのまま動作します。

### ルール (`@yomilo/rules`)

書き方の揺れと書き間違いをまとめて防ぐには、`strict` を渡します。

```ts
import { maxHeadingLevel } from "@yomilo/rules/max-heading-level";
import { strict } from "@yomilo/rules/strict";

createYomilo({ directives: [], rules: strict });
createYomilo({ directives: [], rules: [...strict, maxHeadingLevel(3)] });
```

`unifyBlankLines` と `noInlineDirective` は指摘だけを返し、ほかのルールで指摘された要素は `rejected` になって原文のまま表示されます。
`strict` は保存や公開の前に `check(source, { fix: "safe" })` と合わせて使い、残った `problems` を直す用途に向きます。

ルールは働きごとに3つに分かれ、`strict` は「表記揺れの抑制」と「書き間違いの検出」のすべてを並べた配列です。
名前の先頭は、`no` が禁止、`require` が必須、`unify` が統一、`max` が上限を表します。
それぞれ `@yomilo/rules/no-bare-url` のように、名前をケバブケースにしたサブパスから読み込みます。

#### 表記揺れの抑制（`strict` に含む）

| エクスポート | 検査内容 |
|---|---|
| `unifyMarkdownStyle` | 見出し・強調・リスト・区切り線・コード・改行の書き方を1つに揃える。番号付きリストは1から始まる連番とし、項目の補足は字下げして項目の中に書く |
| `unifyBlankLines` | 先頭と要素の間の余分な空行をなくし、末尾の改行を揃える |
| `noBareUrl` | 裸のURLと `<URL>` を禁止し、`[文字](URL)` に揃える |

#### 書き間違いの検出（`strict` に含む）

| エクスポート | 検査内容 |
|---|---|
| `noUnpairedMarks` | 対にならない `**` と `` ` `` を検出する |
| `noBrokenLink` | リンクにならず文字のまま表示される `[文字](URL)` を検出する |
| `noUnclosedFence` | 閉じていないコードフェンスを検出する |
| `noUnevenTable` | 見出し行と列数の違う行を検出する |
| `noHtml` | 文字のまま表示される生HTMLを検出する |
| `noInlineDirective` | 文の途中に書かれた `::名前` を検出する。要素は隔離せず、指摘だけを返す |
| `requireCodeLanguage` | 言語名のないコードブロックを検出し、`text` を補う |

#### 好みによる制限（`strict` に含まない）

| エクスポート | 検査内容 |
|---|---|
| `maxHeadingLevel(n)` | hnより深い見出しを禁止する |
| `noStrikethrough` | 取り消し線を禁止する |
| `noTaskList` | タスクリストを禁止する |
| `noMarkdownImage` | `![説明](URL)` を禁止し、`image` ディレクティブなどへ揃える |
| `noComplexQuote` | 引用の中身を段落とリストに限る |
| `noDirectiveHeading` | ディレクティブの中の見出しを禁止する |
| `noCjkSpacing` | 日本語と半角英数字の間の空白を禁止する |
| `noFixedSvgColors` | `svg` ディレクティブの固定色を禁止し、テーマ変数へ揃える |

## 独自のディレクティブとルールを定義する

`defineDirective` と `defineRule` で同梱プラグインと同じ形式の拡張を書けます。

```ts
import { createYomilo, defineDirective, defineRule, headingLevel } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";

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

`check` やルールから報告されたセグメントは `rejected` セグメントとして原文のまま保持され、`problems` に位置情報が記録されます。
ルールの `body` で `report(null, …)` とすると、要素を隔離せずに指摘だけを返せます。
修正方法が確定している場合は、`report` の第3引数へ修正内容を渡せます。

- 属性の修正: `report("type", "Callout type must be note, warning, or caution", { value: "warning" })`
- テキスト内容の修正: `report(null, "Use one ！", { start, end, text })`
- ルールによる任意箇所の修正: `report(segment, "Remove space", { span, text: "" })`

ルールは第4引数の範囲で、指摘する位置をセグメントの一部に絞れます。

意味が変わり得る修正には `unsafe: true` を付与します。

## `prepare` と `PrepareContext` で外部データを解決する

`prepare` を持つディレクティブは `PrepareContext<H>` でホスト側のリゾルバ型を宣言できます。
ここで宣言した型は `HostOf<D>` によって合成され、`yomilo.prepare` 呼び出し時に未指定だと型エラーになります。

```ts
import { createYomilo, defineDirective, type PrepareContext } from "@yomilo/core";
import { createHtmlRenderer, dataOf, element } from "@yomilo/html";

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

const yomilo = createYomilo({ directives: [githubRepo], rules: [] });
const toHtml = createHtmlRenderer(yomilo, {
  "github-repo": (directive) => {
    const { stars } = dataOf<{ stars: number }>(directive);
    return [element("div", { className: ["repo-card"] }, [{ type: "text", value: `★ ${stars}` }])];
  },
});
```

コードのシンタックスハイライトを有効にする場合は `@yomilo/highlight` の `highlight` を `yomilo.prepare(segments, { highlight })` へ渡します。
渡さない場合は、色付けなしでプレーンなコードブロックが出力されます。

## HTML 出力・Frontmatter・テーマ

`createHtmlRenderer` には `yomilo` に登録したすべてのディレクティブに対応するレンダラーを渡す必要があります。
不足している場合はコンパイル時と実行時の両方で検出されます。

- `toHtml(ready)` は `{ html, title, headings, frontmatter }` を返します。
- 最初の `# 見出し`（`h1`）は `title` へ抽出され、本文 `html` からは除かれます（2つ目以降の `h1` は本文に残ります）。
- `tweetCardHtml` は投稿日時のフォーマット用にタイムゾーンを必須とするため、`tweetCardHtml({ timeZone: "Asia/Tokyo" })` の形で呼び出します。
- `frontmatter` は `{ format: "yaml" | "toml", value: string }` として原文文字列のまま返るため、必要なパーサーで解釈します。
- `@yomilo/theme/minimal.css` を適用すると `@layer tokens, structure, design` 構成によりライト・ダーク両テーマで見やすく表示されます。
