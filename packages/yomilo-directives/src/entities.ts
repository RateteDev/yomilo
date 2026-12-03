import { asciiLowercase } from "./text.ts";

const ENTITY = /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/giu;

const NAMED: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

const LAST_CODE_POINT = 0x10ffffn;

function numeric(body: string): string | null {
  const hexadecimal = body.charAt(1) === "x" || body.charAt(1) === "X";
  const code = BigInt(hexadecimal ? `0x${body.slice(2)}` : body.slice(1));
  if (code === 0n || code > LAST_CODE_POINT) return null;
  const value = Number(code);
  if (value >= 0xd800 && value <= 0xdfff) return null;
  return String.fromCodePoint(value);
}

export function decodeEntities(text: string): string {
  return text.replace(ENTITY, (whole, body: string) => {
    const decoded = body.startsWith("#")
      ? numeric(body)
      : (NAMED.get(asciiLowercase(body)) ?? null);
    return decoded ?? whole;
  });
}
