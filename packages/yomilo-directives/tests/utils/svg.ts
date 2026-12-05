import { expect } from "bun:test";
import { SaxesParser } from "saxes";
import type { ValidatedSvg } from "../../src/svg/index.ts";
import { checkSvg } from "../../src/svg/index.ts";

export interface Parsed {
  readonly name: string;
  readonly attributes: Record<string, string>;
  text: string;
}

export function accepted(text: string): ValidatedSvg {
  const result = checkSvg(text);
  if (result.type !== "valid") {
    throw new Error(
      `Expected safe SVG to be accepted.\n${text}\n${JSON.stringify(result.problems)}`,
    );
  }
  return result.svg;
}

export function validatedTwice(text: string): ValidatedSvg {
  const before = accepted(text);
  expect(accepted(before.source)).toEqual(before);
  return before;
}

export function elements(svg: ValidatedSvg): Parsed[] {
  const parser = new SaxesParser({ xmlns: false });
  const found: Parsed[] = [];
  const open: Parsed[] = [];
  parser.on("opentag", (tag) => {
    const entry: Parsed = {
      name: tag.name,
      attributes: { ...(tag.attributes as Record<string, string>) },
      text: "",
    };
    found.push(entry);
    open.push(entry);
  });
  parser.on("closetag", () => {
    open.pop();
  });
  parser.on("text", (text) => {
    const current = open[open.length - 1];
    if (current !== undefined) current.text += text;
  });
  parser.on("cdata", (text) => {
    const current = open[open.length - 1];
    if (current !== undefined) current.text += text;
  });
  parser.write(svg.source).close();
  return found;
}

export function named(svg: ValidatedSvg, name: string): Parsed[] {
  return elements(svg).filter((entry) => entry.name === name);
}

export function targetOf(svg: ValidatedSvg, value: string | undefined): string | undefined {
  const id = /^url\(#(.+)\)$/.exec(value ?? "")?.[1] ?? /^#(.+)$/.exec(value ?? "")?.[1];
  if (id === undefined) throw new Error(`Expected a local reference, got: ${value}`);
  return elements(svg).find((entry) => entry.attributes.id === id)?.name;
}
