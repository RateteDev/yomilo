import type { CanonicalCheckResult } from "./types/CanonicalCheckResult.js";
import type { Cursor } from "./types/Cursor.js";
import type { InputState } from "./types/InputState.js";
import type { JsonApiError } from "./types/JsonApiError.js";
import type { MediaDelivery } from "./types/MediaDelivery.js";
import type { MediaKind } from "./types/MediaKind.js";
import type { PageFetch } from "./types/PageFetch.js";
import type { RenderSegment } from "./types/RenderSegment.js";
import type { Segment } from "./types/Segment.js";
import type { SegmentBatch } from "./types/SegmentBatch.js";
import type { SvgCheck } from "./types/SvgCheck.js";
import type { Syntax } from "./types/Syntax.js";
import type { TweetState } from "./types/TweetState.js";
import type { ValidatedSvg } from "./types/ValidatedSvg.js";

export type { AttributeKind } from "./types/AttributeKind.js";
export type { AttributeValue } from "./types/AttributeValue.js";
export type { BlockNode } from "./types/BlockNode.js";
export type { ContentKind } from "./types/ContentKind.js";
export type { Diagnostic } from "./types/Diagnostic.js";
export type { Directive } from "./types/Directive.js";
export type { DirectiveContent } from "./types/DirectiveContent.js";
export type { DirectiveSyntax } from "./types/DirectiveSyntax.js";
export type { FetchState } from "./types/FetchState.js";
export type { Ratio } from "./types/Ratio.js";
export type { RelatedLocation } from "./types/RelatedLocation.js";
export type { RenderBlockNode } from "./types/RenderBlockNode.js";
export type { RenderDirective } from "./types/RenderDirective.js";
export type { RenderDirectiveContent } from "./types/RenderDirectiveContent.js";
export type { SourceSpan } from "./types/SourceSpan.js";
export type { SvgProblem } from "./types/SvgProblem.js";
export type { TweetData } from "./types/TweetData.js";
export type {
  CanonicalCheckResult,
  Cursor,
  InputState,
  JsonApiError,
  MediaDelivery,
  MediaKind,
  PageFetch,
  RenderSegment,
  Segment,
  SegmentBatch,
  SvgCheck,
  Syntax,
  TweetState,
  ValidatedSvg,
};

export class YomiloError extends Error {
  readonly details: JsonApiError;
  constructor(details: JsonApiError);
}

/**
 * 原稿を文書の直下の要素ごとのセグメントに分け、今回新しく確定したものを返す。
 * 毎回原稿の全文を渡し、前回の`cursor`を添えると未確定の部分だけを解析し直す。最初の呼び出しは`null`を渡す。
 * `"partial"`では最後の要素を未確定として`pending`に残し、`"complete"`ではすべてを確定する。
 */
export function segment(
  source: string,
  cursor: Cursor | null,
  input: InputState,
  syntax: Syntax,
  idPrefix: string,
): SegmentBatch;
/** 確定したセグメントを1つ描画準備する。前後のセグメントには依存しない。 */
export function prepareSegment(segment: Segment): RenderSegment;
/** 取得したページのHTMLからURLカードの題名を読む。無ければnull。 */
export function interpretPageTitle(html: string): string | null;
/** Xの`tweet-result`の応答を読む。画像は参照で返す。 */
export function interpretTweetResult(id: string, json: string): TweetState;
export function formatSource(source: string, syntax: Syntax): string;
export function checkCanonical(source: string, syntax: Syntax): CanonicalCheckResult;
export function checkSvg(text: string): SvgCheck;
export function namespaceSvg(svg: ValidatedSvg, prefix: string): ValidatedSvg;
export function checkMediaDelivery(delivery: MediaDelivery, kind: MediaKind): void;
export function checkPageFetch(fetch: PageFetch): void;
export function checkTweetState(state: TweetState): void;
