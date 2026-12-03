// Workersでは既定の入口が使うNodeのファイル読み込みが無いため、wranglerが選ぶworkerd条件でこの入口を使う。
// wranglerはWASMのimportを読み込み済みのモジュールとして渡す。
import wasm from "./pkg/yomilo_wasm_bg.wasm";
import { loadEngine } from "./api.js";

export { YomiloError } from "./api.js";

export const {
  segment,
  prepareSegment,
  interpretPageTitle,
  interpretTweetResult,
  formatSource,
  checkCanonical,
  checkSvg,
  namespaceSvg,
  checkMediaDelivery,
  checkPageFetch,
  checkTweetState,
} = loadEngine(wasm);
