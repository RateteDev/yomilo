import type { Code, Construct, Extension, State, Tokenizer } from "micromark-util-types";

declare module "micromark-util-types" {
  interface TokenTypeMap {
    literalAutolink: "literalAutolink";
    literalAutolinkHttp: "literalAutolinkHttp";
    literalAutolinkWww: "literalAutolinkWww";
  }
}

const HOST = /^(?:https?:\/\/|www\.)[a-z0-9](?:[a-z0-9._%@:+-]*[a-z0-9])?/i;
const PATH_END =
  /[、。，．「」『』（）【】〈〉《》［］｛｝！？：；…`]|\*\*|~~|\*(?=[^\x21-\x7e])|\](?=[([]|$)/;
const TRAILING = /[!"'*,.:;?_~]$/;

function urlLength(text: string): number {
  const host = HOST.exec(text)?.[0].length ?? 0;
  if (host === 0 || !/[/?#]/.test(text.charAt(host))) return host;
  const end = text.slice(host).search(PATH_END);
  let url = end === -1 ? text : text.slice(0, host + end);
  while (
    TRAILING.test(url) ||
    (url.endsWith(")") && url.split(")").length > url.split("(").length)
  ) {
    url = url.slice(0, -1);
  }
  return url.length;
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
      const read: State = (code) => {
        if (code === null || code <= 32 || code === 60) {
          remaining = urlLength(text);
          return remaining === 0 ? missing(code) : found(code);
        }
        text += String.fromCharCode(code);
        if (!mayStartUrl(text)) return missing(code);
        ahead.consume(code);
        return read;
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
