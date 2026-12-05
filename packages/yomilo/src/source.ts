export interface SourcePoint {
  byteOffset: number;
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

const ASCII = /^\p{ASCII}*$/u;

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

function byteOffsets(text: string): Uint32Array {
  const offsets = new Uint32Array(text.length + 1);
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    offsets[index] = bytes;
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        offsets[index + 1] = bytes + 2;
        bytes += 4;
        index += 1;
      } else bytes += 3;
    } else bytes += 3;
  }
  offsets[text.length] = bytes;
  return offsets;
}

export function indexOfByte(text: string, byte: number): number | null {
  let bytes = 0;
  let index = 0;
  while (bytes < byte && index < text.length) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    } else bytes += 3;
    index += 1;
  }
  return bytes === byte ? index : null;
}

export class Source {
  readonly text: string;
  readonly lineStarts: number[];
  private readonly spans = new WeakMap<object, SourceSpan>();
  private offsets: Uint32Array | null | undefined;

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

  byte(index: number): number {
    if (this.offsets === undefined) {
      this.offsets = ASCII.test(this.text) ? null : byteOffsets(this.text);
    }
    return this.offsets === null ? index : (this.offsets[index] as number);
  }

  isCharBoundary(index: number): boolean {
    if (index < 0 || index > this.text.length) return false;
    if (index === 0 || index === this.text.length) return true;
    const before = this.text.charCodeAt(index - 1);
    const after = this.text.charCodeAt(index);
    return !(before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff);
  }

  point(index: number): SourcePoint {
    const lineIndex = partitionPoint(this.lineStarts, (start) => start <= index) - 1;
    const lineStart = this.lineStarts[lineIndex] as number;
    let column = index - lineStart;
    for (let position = lineStart; position < index; position += 1) {
      const code = this.text.charCodeAt(position);
      if (code >= 0xdc00 && code <= 0xdfff) {
        const before = this.text.charCodeAt(position - 1);
        if (position > lineStart && before >= 0xd800 && before <= 0xdbff) column -= 1;
      }
    }
    return { byteOffset: this.byte(index), line: lineIndex + 1, column: column + 1 };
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

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function spanText(source: string, span: SourceSpan): string {
  return decoder.decode(encoder.encode(source).slice(span.start.byteOffset, span.end.byteOffset));
}

export function sourceSpan(source: string, start: number, end: number): SourceSpan {
  const index = (byte: number): number => {
    const found = indexOfByte(source, byte);
    if (found === null) throw new Error(`Byte offset ${byte} is not on a character boundary`);
    return found;
  };
  return new Source(source).span(index(start), index(end));
}
