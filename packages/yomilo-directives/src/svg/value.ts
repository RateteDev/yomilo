import {
  asciiLowercase,
  isAlphanumeric,
  isAsciiAlphanumericCode,
  isAsciiDigitCode,
  isAsciiHexDigitCode,
  isAsciiWhitespace,
  isControl,
  splitAsciiWhitespace,
  splitMatching,
  stripPrefix,
  stripSuffix,
  trim,
  trimStartMatching,
} from "../text.ts";
import type { EnumKind, Kind } from "./policy.ts";

const COLORS: readonly string[] = [
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgreen",
  "darkgrey",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "green",
  "greenyellow",
  "grey",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgreen",
  "lightgrey",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen",
  "transparent",
  "currentcolor",
  "inherit",
  "initial",
  "unset",
  "revert",
];

const TIMING_EVENTS: readonly string[] = [
  "click",
  "dblclick",
  "mousedown",
  "mouseup",
  "mouseover",
  "mousemove",
  "mouseout",
  "mouseenter",
  "mouseleave",
  "pointerdown",
  "pointerup",
  "pointerover",
  "pointerout",
  "pointerenter",
  "pointerleave",
  "pointermove",
  "focusin",
  "focusout",
  "focus",
  "blur",
  "activate",
  "DOMActivate",
  "load",
  "SVGLoad",
  "resize",
  "SVGResize",
  "scroll",
  "SVGScroll",
];

function isEnumKind(kind: Kind): kind is EnumKind {
  return typeof kind === "object";
}

export function expected(kind: Kind): string {
  if (isEnumKind(kind)) return kind.enum.replaceAll("|", ", ");
  switch (kind) {
    case "Id":
    case "Identifier":
      return "a nonempty name using letters, digits, underscore, hyphen, dot, or colon";
    case "IdList":
      return "space-separated local SVG IDs";
    case "Href":
      return "#id pointing to a declared ID in this SVG; data and external URLs are not allowed";
    case "Url":
      return "none or url(#id) pointing to a declared ID in this SVG";
    case "Color":
      return "a CSS named/hex/functional color, currentColor, or var(--token)";
    case "Paint":
      return "a color, none, context-fill, context-stroke, or url(#id)";
    case "Path":
      return "SVG path commands and numeric coordinates";
    case "Transform":
      return "matrix, translate, scale, rotate, skewX, or skewY with numeric arguments";
    case "Timing":
      return "clock offsets, indefinite, local SVG events, or local animation ID.begin/ID.end/ID.repeat(n) with optional offsets";
    case "Clock":
      return "a nonnegative SMIL clock, media, or indefinite";
    case "Repeat":
      return "a positive repeat count or indefinite";
    case "KeyTimes":
      return "semicolon-separated numbers between 0 and 1";
    case "KeySplines":
      return "semicolon-separated groups of four numbers between 0 and 1";
    case "Length":
    case "PositiveLength":
    case "Lengths":
      return "numeric SVG lengths with standard units or percentages";
    case "ViewBox":
      return "four numbers with positive width and height";
    case "AspectRatio":
      return "none or xMin/xMid/xMax YMin/YMid/YMax alignment with optional meet or slice";
    case "FontFamily":
      return "local font-family names; URL functions and CSS escapes are not allowed";
    case "FontSize":
      return "a standard font-size keyword or nonnegative length";
    case "FontWeight":
      return "normal, bold, bolder, lighter, inherit, or a number between 1 and 1000";
    case "Opacity":
      return "a nonnegative number or percentage";
    case "Angle":
    case "Orient":
    case "MotionRotate":
      return "an angle or an element-specific auto orientation";
    case "Dasharray":
      return "none or nonnegative SVG lengths";
    case "Spacing":
    case "BaselineShift":
      return "an SVG length or a spacing/baseline keyword";
    case "Clip":
      return "auto or rect() with four lengths or auto values";
    case "Text":
      return "plain XML text";
    case "Number":
    case "Nonnegative":
    case "Integer":
    case "PositiveInteger":
    case "Numbers":
    case "PositiveNumbers":
    case "Points":
      return "finite numeric values of the element's required type";
    case "AttributeName":
    case "AnimatedValue":
    case "AnimatedValues":
      return "a safe drawing animation target and matching values";
  }
}

const UNSIGNED_32 = /^\+?[0-9]+$/;
const SIGNED_64 = /^[+-]?[0-9]+$/;
const MAX_I64 = 9223372036854775807n;
const MIN_I64 = -9223372036854775808n;
const MAX_U32 = 4294967295n;

export function parseU32(value: string): number | null {
  if (!UNSIGNED_32.test(value)) return null;
  const parsed = BigInt(value.startsWith("+") ? value.slice(1) : value);
  return parsed <= MAX_U32 ? Number(parsed) : null;
}

function parseI64(value: string): boolean {
  if (!SIGNED_64.test(value)) return false;
  const parsed = BigInt(value.startsWith("+") ? value.slice(1) : value);
  return parsed >= MIN_I64 && parsed <= MAX_I64;
}

function isAsciiWhitespaceOrComma(ch: string): boolean {
  return isAsciiWhitespace(ch) || ch === ",";
}

export function valid(kind: Kind, input: string): boolean {
  if (kind === "Text") return true;
  if (kind === "Id") return id(input);
  const value = trim(input);
  if (value.length === 0) {
    return kind === "IdList" || kind === "Path" || kind === "Points" || kind === "Transform";
  }
  for (const ch of value) if (isControl(ch) && !isAsciiWhitespace(ch)) return false;
  if (isEnumKind(kind)) return kind.enum.split("|").some((candidate) => candidate === value);
  switch (kind) {
    case "Identifier":
      return id(value);
    case "IdList":
      return splitAsciiWhitespace(value).every(id);
    case "Number":
      return number(value) !== null;
    case "Nonnegative": {
      const parsed = number(value);
      return parsed !== null && parsed >= 0;
    }
    case "Integer":
      return parseI64(value);
    case "PositiveInteger": {
      const parsed = parseU32(value);
      return parsed !== null && parsed > 0;
    }
    case "Length":
      return length(value, false);
    case "PositiveLength":
      return length(value, true);
    case "Lengths":
      return lengthList(value, false);
    case "Numbers":
      return numbers(value) !== null;
    case "PositiveNumbers": {
      const parsed = numbers(value);
      return parsed?.every((candidate) => candidate >= 0) ?? false;
    }
    case "Points": {
      const parsed = numbers(value);
      return parsed !== null && parsed.length >= 2 && parsed.length % 2 === 0;
    }
    case "Path":
      return /^[0-9\t\n\f\r MmZzLlHhVvCcSsQqTtAaEe.,+-]*$/.test(value);
    case "Transform":
      return transform(value);
    case "ViewBox": {
      const parsed = numbers(value);
      return (
        parsed !== null &&
        parsed.length === 4 &&
        (parsed[2] as number) > 0 &&
        (parsed[3] as number) > 0
      );
    }
    case "AspectRatio":
      return aspectRatio(value);
    case "Color":
      return color(value);
    case "Paint":
      return paint(value);
    case "FontFamily":
      return fontFamily(value);
    case "FontSize":
      return (
        [
          "xx-small",
          "x-small",
          "small",
          "medium",
          "large",
          "x-large",
          "xx-large",
          "xxx-large",
          "larger",
          "smaller",
          "inherit",
        ].includes(value) || length(value, true)
      );
    case "FontWeight": {
      if (["normal", "bold", "bolder", "lighter", "inherit"].includes(value)) return true;
      const parsed = number(value);
      return parsed !== null && parsed >= 1 && parsed <= 1000;
    }
    case "Opacity": {
      const parsed = number(stripSuffix(value, "%") ?? value);
      return parsed !== null && parsed >= 0;
    }
    case "Angle":
      return angle(value);
    case "Orient":
      return value === "auto" || value === "auto-start-reverse" || angle(value);
    case "MotionRotate":
      return value === "auto" || value === "auto-reverse" || angle(value);
    case "Dasharray":
      return value === "none" || lengthList(value, true);
    case "Spacing":
      return value === "normal" || length(value, false);
    case "BaselineShift":
      return value === "baseline" || value === "sub" || value === "super" || length(value, false);
    case "Clip": {
      if (value === "auto") return true;
      const args = functionArguments(value, "rect");
      if (args === null) return false;
      const parts = splitMatching(args, isAsciiWhitespaceOrComma).filter((part) => part.length > 0);
      return parts.length === 4 && parts.every((part) => part === "auto" || length(part, false));
    }
    case "Href":
      return fragment(value) !== null;
    case "Url":
      return value === "none" || urlFragment(value) !== null;
    case "Timing":
      return timing(value) !== null;
    case "Clock":
      return value === "indefinite" || value === "media" || clock(value) !== null;
    case "Repeat": {
      if (value === "indefinite") return true;
      const parsed = number(value);
      return parsed !== null && parsed > 0;
    }
    case "KeyTimes":
      return value.split(";").every((part) => {
        const parsed = number(trim(part));
        return parsed !== null && parsed >= 0 && parsed <= 1;
      });
    case "KeySplines":
      return value.split(";").every((part) => {
        const parsed = numbers(trim(part));
        return (
          parsed !== null &&
          parsed.length === 4 &&
          parsed.every((candidate) => candidate >= 0 && candidate <= 1)
        );
      });
    case "AttributeName":
    case "AnimatedValue":
    case "AnimatedValues":
      return false;
  }
}

export function id(value: string): boolean {
  if (value.length === 0) return false;
  for (const ch of value) {
    if (!(isAlphanumeric(ch) || ch === "_" || ch === "-" || ch === "." || ch === ":")) return false;
  }
  return true;
}

export function fragment(value: string): string | null {
  const rest = stripPrefix(value, "#");
  return rest !== null && id(rest) ? rest : null;
}

export function urlFragment(value: string): string | null {
  const arguments_ = functionArguments(trim(value), "url");
  if (arguments_ === null) return null;
  let inner = trim(arguments_);
  if (inner.startsWith("'")) {
    const unquoted = stripSuffix(inner.slice(1), "'");
    if (unquoted === null) return null;
    inner = unquoted;
  } else if (inner.startsWith('"')) {
    const unquoted = stripSuffix(inner.slice(1), '"');
    if (unquoted === null) return null;
    inner = unquoted;
  }
  return fragment(inner);
}

export function references(kind: Kind, input: string): string[] {
  const value = trim(input);
  switch (kind) {
    case "Href": {
      const target = fragment(value);
      return target === null ? [] : [target];
    }
    case "Url":
    case "Paint": {
      const target = urlFragment(value);
      return target === null ? [] : [target];
    }
    case "IdList":
      return splitAsciiWhitespace(value);
    case "Timing":
      return timing(value) ?? [];
    default:
      return [];
  }
}

export function number(value: string): number | null {
  const prefix = numericPrefix(value);
  if (prefix === null) return null;
  return prefix[1] === value.length ? prefix[0] : null;
}

export function numericPrefix(value: string): [number, number] | null {
  const first = value.charAt(0);
  let end = first === "+" || first === "-" ? 1 : 0;
  const start = end;
  while (isAsciiDigitCode(value.charCodeAt(end))) end += 1;
  let digits = end - start;
  if (value.charAt(end) === ".") {
    end += 1;
    const fractionStart = end;
    while (isAsciiDigitCode(value.charCodeAt(end))) end += 1;
    digits += end - fractionStart;
  }
  if (digits === 0) return null;
  const marker = value.charAt(end);
  if (marker === "e" || marker === "E") {
    const next = value.charCodeAt(end + 1);
    if (isAsciiDigitCode(next) || next === 0x2b || next === 0x2d) {
      end += 1;
      const sign = value.charAt(end);
      if (sign === "+" || sign === "-") end += 1;
      const exponentStart = end;
      while (isAsciiDigitCode(value.charCodeAt(end))) end += 1;
      if (end === exponentStart) return null;
    }
  }
  const parsed = Number(value.slice(0, end));
  return Number.isFinite(parsed) ? [parsed, end] : null;
}

export function numbers(input: string): number[] | null {
  let value = input;
  const result: number[] = [];
  while (value.length > 0) {
    value = trimStartMatching(value, isAsciiWhitespaceOrComma);
    if (value.length === 0) break;
    const prefix = numericPrefix(value);
    if (prefix === null) return null;
    result.push(prefix[0]);
    value = value.slice(prefix[1]);
  }
  return result.length > 0 ? result : null;
}

const LENGTH_UNITS = [
  "",
  "%",
  "px",
  "em",
  "ex",
  "ch",
  "rem",
  "vw",
  "vh",
  "vmin",
  "vmax",
  "cm",
  "mm",
  "Q",
  "in",
  "pt",
  "pc",
];

function length(value: string, nonnegative: boolean): boolean {
  const prefix = numericPrefix(value);
  if (prefix === null) return false;
  return (!nonnegative || prefix[0] >= 0) && LENGTH_UNITS.includes(value.slice(prefix[1]));
}

function lengthList(value: string, nonnegative: boolean): boolean {
  const parts = splitMatching(value, isAsciiWhitespaceOrComma).filter((part) => part.length > 0);
  return parts.length > 0 && parts.every((part) => length(part, nonnegative));
}

function angle(value: string): boolean {
  const prefix = numericPrefix(value);
  return prefix !== null && ["", "deg", "rad", "grad", "turn"].includes(value.slice(prefix[1]));
}

export function functionArguments(value: string, name: string): string | null {
  if (value.length < name.length) return null;
  if (asciiLowercase(value.slice(0, name.length)) !== name) return null;
  const opened = stripPrefix(value.slice(name.length), "(");
  if (opened === null) return null;
  return stripSuffix(opened, ")");
}

function isHexDigits(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (!isAsciiHexDigitCode(value.charCodeAt(i))) return false;
  }
  return true;
}

function percentageNumber(part: string): boolean {
  return number(stripSuffix(part, "%") ?? part) !== null;
}

function color(value: string): boolean {
  const lower = asciiLowercase(value);
  if (COLORS.includes(lower)) return true;
  const hex = stripPrefix(value, "#");
  if (hex !== null) {
    return [3, 4, 6, 8].includes(hex.length) && isHexDigits(hex);
  }
  const variable = functionArguments(value, "var");
  if (variable !== null) {
    const token = stripPrefix(trim(variable), "--");
    if (token === null || token.length === 0) return false;
    for (let i = 0; i < token.length; i += 1) {
      const code = token.charCodeAt(i);
      if (!(isAsciiAlphanumericCode(code) || code === 0x2d || code === 0x5f)) return false;
    }
    return true;
  }
  for (const name of ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"]) {
    const args = functionArguments(value, name);
    if (args !== null) {
      const parts = splitMatching(
        args,
        (ch) => isAsciiWhitespace(ch) || ch === "," || ch === "/",
      ).filter((part) => part.length > 0);
      return (
        (parts.length === 3 || parts.length === 4) &&
        parts.every((part) => percentageNumber(part) || angle(part))
      );
    }
  }
  const spaced = functionArguments(value, "color");
  if (spaced !== null) {
    const words = splitAsciiWhitespace(spaced);
    const space = words[0];
    if (
      space === undefined ||
      ![
        "srgb",
        "srgb-linear",
        "display-p3",
        "a98-rgb",
        "prophoto-rgb",
        "rec2020",
        "xyz",
        "xyz-d50",
        "xyz-d65",
      ].includes(space)
    ) {
      return false;
    }
    const remaining = words.slice(1).join(" ");
    const parts = splitMatching(remaining, (ch) => isAsciiWhitespace(ch) || ch === "/").filter(
      (part) => part.length > 0,
    );
    return (parts.length === 3 || parts.length === 4) && parts.every(percentageNumber);
  }
  return false;
}

export function paint(value: string): boolean {
  return (
    value === "none" ||
    value === "context-fill" ||
    value === "context-stroke" ||
    color(value) ||
    urlFragment(value) !== null
  );
}

function fontFamily(value: string): boolean {
  let quote: string | null = null;
  for (const ch of value) {
    if ((ch === "'" || ch === '"') && quote === ch) {
      quote = null;
    } else if ((ch === "'" || ch === '"') && quote === null) {
      quote = ch;
    } else if (!(isAlphanumeric(ch) || ch === " " || ch === "-" || ch === "_" || ch === ",")) {
      return false;
    }
  }
  return quote === null;
}

export function transformArguments(name: string, value: string): boolean {
  const parsed = numbers(value);
  if (parsed === null) return false;
  switch (name) {
    case "matrix":
      return parsed.length === 6;
    case "translate":
    case "scale":
      return parsed.length === 1 || parsed.length === 2;
    case "rotate":
      return parsed.length === 1 || parsed.length === 3;
    case "skewX":
    case "skewY":
      return parsed.length === 1;
    default:
      return false;
  }
}

function transform(input: string): boolean {
  let value = input;
  if (value === "none") return true;
  while (trim(value).length > 0) {
    value = trimStartMatching(value, isAsciiWhitespaceOrComma);
    const open = value.indexOf("(");
    if (open < 0) return false;
    const close = value.indexOf(")", open + 1) - (open + 1);
    if (close < 0) return false;
    if (!transformArguments(trim(value.slice(0, open)), value.slice(open + 1, open + 1 + close))) {
      return false;
    }
    value = value.slice(open + close + 2);
  }
  return true;
}

const ALIGNMENTS = [
  "xMinYMin",
  "xMidYMin",
  "xMaxYMin",
  "xMinYMid",
  "xMidYMid",
  "xMaxYMid",
  "xMinYMax",
  "xMidYMax",
  "xMaxYMax",
];

function aspectRatio(value: string): boolean {
  const all = splitAsciiWhitespace(value);
  const tokens = all[0] === "defer" ? all.slice(1) : all;
  if (tokens.length === 1 && tokens[0] === "none") return true;
  if (tokens.length === 1) return ALIGNMENTS.includes(tokens[0] as string);
  if (tokens.length === 2 && (tokens[1] === "meet" || tokens[1] === "slice")) {
    return ALIGNMENTS.includes(tokens[0] as string);
  }
  return false;
}

export function clock(input: string): number | null {
  const value = trim(input);
  if (value.includes(":")) {
    const parts = value.split(":");
    let hours: number;
    let minutes: string;
    let seconds: string;
    if (parts.length === 2) {
      hours = 0;
      minutes = parts[0] as string;
      seconds = parts[1] as string;
    } else if (parts.length === 3) {
      const parsedHours = number(parts[0] as string);
      if (parsedHours === null) return null;
      hours = parsedHours;
      minutes = parts[1] as string;
      seconds = parts[2] as string;
    } else {
      return null;
    }
    const minutesNumber = number(minutes);
    if (minutesNumber === null) return null;
    const secondsNumber = number(seconds);
    if (secondsNumber === null) return null;
    return hours >= 0 &&
      minutes.length === 2 &&
      minutesNumber >= 0 &&
      minutesNumber < 60 &&
      secondsNumber >= 0 &&
      secondsNumber < 60
      ? hours * 3600 + minutesNumber * 60 + secondsNumber
      : null;
  }
  const prefix = numericPrefix(value);
  if (prefix === null) return null;
  let scale: number;
  switch (value.slice(prefix[1])) {
    case "":
    case "s":
      scale = 1;
      break;
    case "ms":
      scale = 0.001;
      break;
    case "min":
      scale = 60;
      break;
    case "h":
      scale = 3600;
      break;
    default:
      return null;
  }
  if (!(prefix[0] >= 0)) return null;
  const result = prefix[0] * scale;
  return Number.isFinite(result) ? result : null;
}

function offset(value: string): boolean {
  const unsigned = trimStartMatching(trim(value), (ch) => ch === "+" || ch === "-");
  return clock(trim(unsigned)) !== null;
}

const TIMING_MARKERS = [".begin", ".end", ".repeat("];

export function timingReference(value: string): [string, string] | null {
  for (const marker of TIMING_MARKERS) {
    const position = value.lastIndexOf(marker);
    if (position < 0) continue;
    const target = value.slice(0, position);
    if (!id(target)) continue;
    let rest = value.slice(position + marker.length);
    if (marker === ".repeat(") {
      const close = rest.indexOf(")");
      if (close < 0) return null;
      if (parseU32(rest.slice(0, close)) === null) return null;
      rest = rest.slice(close + 1);
    }
    rest = trim(rest);
    if (rest.length === 0 || ((rest.startsWith("+") || rest.startsWith("-")) && offset(rest))) {
      return [target, value.slice(position)];
    }
  }
  for (const event of TIMING_EVENTS) {
    const position = value.lastIndexOf(event);
    if (
      position > 0 &&
      value.charAt(position - 1) === "." &&
      id(value.slice(0, position - 1)) &&
      eventTime(value.slice(position), event)
    ) {
      return [value.slice(0, position - 1), value.slice(position - 1)];
    }
  }
  return null;
}

export function syncbase(value: string, reference: string): boolean {
  return value.split(";").some((token) => {
    const parsed = timingReference(trim(token));
    return (
      parsed !== null &&
      parsed[0] === reference &&
      TIMING_MARKERS.some((prefix) => parsed[1].startsWith(prefix))
    );
  });
}

function eventTime(value: string, event: string): boolean {
  const rest = stripPrefix(value, event);
  if (rest === null) return false;
  const trimmed = trim(rest);
  return (
    trimmed.length === 0 ||
    ((trimmed.startsWith("+") || trimmed.startsWith("-")) && offset(trimmed))
  );
}

function timing(value: string): string[] | null {
  const found: string[] = [];
  for (const raw of value.split(";")) {
    const token = trim(raw);
    if (
      token === "indefinite" ||
      offset(token) ||
      TIMING_EVENTS.some((event) => eventTime(token, event))
    ) {
      continue;
    }
    const parsed = timingReference(token);
    if (parsed === null) return null;
    found.push(parsed[0]);
  }
  return found;
}
