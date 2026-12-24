import { type CodeBlock, spanText } from "@yomilo/core";

export function fenceIsClosed(source: string, code: CodeBlock): boolean {
  const lines = spanText(source, code.span).split(/\r\n|\r|\n/);
  const opening = /^(?:`{3,}|~{3,})/.exec(lines[0] as string)?.[0];
  const closing = /(`{3,}|~{3,})[ \t]*$/.exec(lines[lines.length - 1] as string)?.[1];
  if (opening === undefined || closing === undefined || lines.length < 2) return false;
  const content = code.value === "" ? lines.length - 2 : code.value.split("\n").length;
  return closing.startsWith(opening) && content === lines.length - 2;
}
