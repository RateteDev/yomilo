import type { Code, Construct, Extension, State, Tokenizer } from "micromark-util-types";

declare module "micromark-util-types" {
  interface TokenTypeMap {
    literalAutolink: "literalAutolink";
    literalAutolinkHttp: "literalAutolinkHttp";
    literalAutolinkWww: "literalAutolinkWww";
  }
}

const PREFIX = /^(?:https?:\/\/|www\.)/i;
const LONGEST_PREFIX = 8;
const HOST = /^(?:https?:\/\/|www\.)[a-z0-9](?:[a-z0-9._%@:+-]*[a-z0-9])?/i;
const HOST_CHARACTER = /[a-z0-9._%@:+-]/i;
const PATH_END =
  /(?:[、。，．「」『』（）【】〈〉《》［］｛｝！？：；…`]|\*\*|~~|\*[^\x21-\x7e]|\][([])$/;
const TRAILING = /[!"'*,.:;?_~]/;

function count(text: string, character: string): number {
  return text.split(character).length - 1;
}

function urlLength(text: string, pathStart: number | null): number {
  const host = HOST.exec(text)?.[0].length ?? 0;
  if (host === 0 || pathStart !== host) return host;
  const url = text.replace(PATH_END, "");
  let end = url.length;
  let extra = count(url, ")") - count(url, "(");
  for (; end > host; end -= 1) {
    const last = url.charAt(end - 1);
    if (last === ")" && extra > 0) extra -= 1;
    else if (!TRAILING.test(last) && !(last === "]" && end === text.length)) break;
  }
  return end;
}

function mayStartUrl(text: string): boolean {
  const start = text.toLowerCase();
  return ["http://", "https://", "www."].some(
    (prefix) => prefix.startsWith(start) || start.startsWith(prefix),
  );
}

const tokenize: Tokenizer = (effects, ok, nok) => {
  let text = "";
  let remaining = 0;
  let type: "literalAutolinkHttp" | "literalAutolinkWww" = "literalAutolinkHttp";
  const peek: Construct = {
    partial: true,
    tokenize: (ahead, found, missing) => {
      let pathStart: number | null = null;
      const finish: State = (code) => {
        remaining = urlLength(text, pathStart);
        return remaining === 0 ? missing(code) : found(code);
      };
      const ends = (character: string): boolean => {
        if (pathStart !== null) return PATH_END.test(text.slice(-2));
        const prefix = PREFIX.exec(text.slice(0, LONGEST_PREFIX))?.[0].length;
        if (prefix === undefined || text.length === prefix) return false;
        if (/[a-z0-9][/?#]$/i.test(text.slice(-2))) pathStart = text.length - 1;
        return pathStart === null && !HOST_CHARACTER.test(character);
      };
      const read: State = (code) => {
        if (code === null || code <= 32 || code === 60) return finish(code);
        const character = String.fromCharCode(code);
        text += character;
        if (text.length <= LONGEST_PREFIX && !mayStartUrl(text)) return missing(code);
        ahead.consume(code);
        return ends(character) ? finish : read;
      };
      return read;
    },
  };
  const url: State = (code) => {
    if (remaining === 0) {
      effects.exit(type);
      effects.exit("literalAutolink");
      return ok(code);
    }
    remaining -= 1;
    effects.consume(code);
    return url;
  };
  const enter: State = (code) => {
    if (/^w/i.test(text)) type = "literalAutolinkWww";
    effects.enter("literalAutolink");
    effects.enter(type);
    return url(code);
  };
  return effects.check(peek, enter, nok);
};

const construct: Construct = {
  name: "bareUrl",
  tokenize,
  previous: (code: Code) => code === null || !/[a-z0-9/.@]/i.test(String.fromCharCode(code)),
};

export const bareUrl: Extension = {
  text: { 72: construct, 87: construct, 104: construct, 119: construct },
  disable: { null: ["wwwAutolink", "protocolAutolink"] },
};
