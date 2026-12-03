import * as raw from "./pkg/yomilo_wasm.js";

export class YomiloError extends Error {
  constructor(details) {
    super(details.message);
    this.name = "YomiloError";
    this.details = details;
  }
}

function invoke(call) {
  try {
    return call();
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    let details;
    try {
      details = JSON.parse(error.message);
    } catch {
      throw error;
    }
    throw new YomiloError(details);
  }
}

// WASMの読み込み方は実行環境ごとに違う（Nodeはファイル、Workersはimportしたモジュール、ブラウザは取得したバイト列）ため、
// 本体の受け取りを利用側に任せ、呼び方だけをここで揃える。
export function loadEngine(module) {
  raw.initSync({ module });
  return {
    segment: (source, cursor, input, syntax, idPrefix) =>
      invoke(() =>
        JSON.parse(
          raw.segment(source, JSON.stringify(cursor), input, JSON.stringify(syntax), idPrefix),
        ),
      ),
    prepareSegment: (segment) => invoke(() => JSON.parse(raw.prepareSegment(JSON.stringify(segment)))),
    interpretPageTitle: (html) => invoke(() => JSON.parse(raw.interpretPageTitle(html))),
    interpretTweetResult: (id, json) =>
      invoke(() => JSON.parse(raw.interpretTweetResult(id, json))),
    formatSource: (source, syntax) => invoke(() => raw.formatSource(source, JSON.stringify(syntax))),
    checkCanonical: (source, syntax) =>
      invoke(() => JSON.parse(raw.checkCanonical(source, JSON.stringify(syntax)))),
    checkSvg: (text) => invoke(() => JSON.parse(raw.checkSvg(text))),
    namespaceSvg: (svg, prefix) => invoke(() => JSON.parse(raw.namespaceSvg(JSON.stringify(svg), prefix))),
    checkMediaDelivery: (delivery, kind) =>
      invoke(() => raw.checkMediaDelivery(JSON.stringify(delivery), kind)),
    checkPageFetch: (fetch) => invoke(() => raw.checkPageFetch(JSON.stringify(fetch))),
    checkTweetState: (state) => invoke(() => raw.checkTweetState(JSON.stringify(state))),
  };
}
