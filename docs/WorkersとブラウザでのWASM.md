# WorkersとブラウザでのWASM

## Workers

wrangler（Cloudflare Workers）では、既定の入口がWASMをモジュールとして読み込むため、READMEの使い方がそのまま動きます。

## ブラウザ

`@yomilo/wasm/web`の`loadEngine`へ、WASMの本体を渡して初期化し、得たエンジンを`createYomilo`へ渡します。

```ts
import { createYomilo } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { loadEngine } from "@yomilo/wasm/web";

// WASMの本体（@yomilo/wasm/yomilo_wasm_bg.wasm）を、利用側が置いた場所から取得する
const wasm = await fetch("/yomilo_wasm_bg.wasm").then((r) => r.arrayBuffer());
// 既定の入口と同じ関数を持つエンジンを得る
const engine = loadEngine(wasm);
const yomilo = createYomilo({ engine, directives: [callout], rules: [] });
const { segments } = yomilo.check(source);
```
