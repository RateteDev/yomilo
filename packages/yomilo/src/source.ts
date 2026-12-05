export interface SourcePoint {
  offset: number;
  line: number;
  column: number;
}

export interface SourceSpan {
  start: SourcePoint;
  end: SourcePoint;
}

export interface Line {
  text: string;
  start: number;
  end: number;
}

function partitionPoint(values: readonly number[], predicate: (value: number) => boolean): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (predicate(values[middle] as number)) low = middle + 1;
    else high = middle;
  }
  return low;
}

export class Source {
  readonly text: string;
  readonly lineStarts: number[];
  private readonly spans = new WeakMap<object, SourceSpan>();

  constructor(text: string) {
    this.text = text;
    const starts = [0];
    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      if (code === 13) {
        if (text.charCodeAt(index + 1) === 10) index += 1;
        starts.push(index + 1);
      } else if (code === 10) starts.push(index + 1);
    }
    this.lineStarts = starts;
  }

  locate<T extends object>(node: T, span: SourceSpan): T {
    this.spans.set(node, span);
    return node;
  }

  spanOf(node: object): SourceSpan {
    return this.spans.get(node) as SourceSpan;
  }

  isCharBoundary(index: number): boolean {
    if (index < 0 || index > this.text.length) return false;
    if (index === 0 || index === this.text.length) return true;
    const before = this.text.charCodeAt(index - 1);
    const after = this.text.charCodeAt(index);
    return !(before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff);
  }

  point(index: number): SourcePoint {
    const line = partitionPoint(this.lineStarts, (start) => start <= index);
    return { offset: index, line, column: index - (this.lineStarts[line - 1] as number) + 1 };
  }

  span(start: number, end: number): SourceSpan {
    return { start: this.point(start), end: this.point(end) };
  }

  lineStart(index: number): number {
    return this.lineStarts[
      partitionPoint(this.lineStarts, (start) => start <= index) - 1
    ] as number;
  }

  isLineStart(index: number): boolean {
    const position = partitionPoint(this.lineStarts, (start) => start < index);
    return this.lineStarts[position] === index;
  }

  wholeSpan(): SourceSpan {
    return this.span(0, this.text.length);
  }

  lines(start: number, end: number): Line[] {
    const lines: Line[] = [];
    let lineStart = start;
    let index = start;
    while (index < end) {
      const code = this.text.charCodeAt(index);
      if (code === 10 || code === 13) {
        const contentEnd = index;
        if (code === 13 && this.text.charCodeAt(index + 1) === 10 && index + 1 < end) index += 1;
        index += 1;
        lines.push({ text: this.text.slice(lineStart, contentEnd), start: lineStart, end: index });
        lineStart = index;
      } else index += 1;
    }
    if (lineStart < end) {
      lines.push({ text: this.text.slice(lineStart, end), start: lineStart, end });
    }
    return lines;
  }
}

export function spanText(source: string, span: SourceSpan): string {
  return source.slice(span.start.offset, span.end.offset);
}

export function sourceSpan(source: string, start: number, end: number): SourceSpan {
  const text = new Source(source);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start > end ||
    !text.isCharBoundary(start) ||
    !text.isCharBoundary(end)
  ) {
    throw new RangeError(
      `The range ${start}..${end} is not a range of whole characters within the source`,
    );
  }
  return text.span(start, end);
}
