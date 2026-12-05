export type SimpleKind =
  | "id"
  | "identifier"
  | "id-list"
  | "text"
  | "number"
  | "nonnegative"
  | "integer"
  | "positive-integer"
  | "length"
  | "positive-length"
  | "lengths"
  | "numbers"
  | "positive-numbers"
  | "points"
  | "path"
  | "transform"
  | "view-box"
  | "aspect-ratio"
  | "color"
  | "paint"
  | "font-family"
  | "font-size"
  | "font-weight"
  | "opacity"
  | "angle"
  | "orient"
  | "motion-rotate"
  | "dasharray"
  | "spacing"
  | "baseline-shift"
  | "clip"
  | "href"
  | "url"
  | "timing"
  | "clock"
  | "repeat"
  | "key-times"
  | "key-splines"
  | "attribute-name"
  | "animated-value"
  | "animated-values";

export interface EnumKind {
  readonly enum: string;
}

export type Kind = SimpleKind | EnumKind;

function enumeration(values: string): EnumKind {
  return { enum: values };
}

export const ELEMENTS: readonly string[] = [
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "switch",
  "a",
  "view",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "text",
  "tspan",
  "textPath",
  "title",
  "desc",
  "marker",
  "linearGradient",
  "radialGradient",
  "stop",
  "pattern",
  "clipPath",
  "mask",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
  "animate",
  "animateTransform",
  "animateMotion",
  "mpath",
  "set",
];

export const ANIMATABLE: readonly string[] = [
  "href",
  "xlink:href",
  "filter",
  "clip-path",
  "mask",
  "marker-start",
  "marker-mid",
  "marker-end",
  "font-family",
  "font-style",
  "font-variant",
  "font-stretch",
  "values",
  "type",
  "x",
  "y",
  "width",
  "height",
  "rx",
  "ry",
  "cx",
  "cy",
  "r",
  "x1",
  "y1",
  "x2",
  "y2",
  "dx",
  "dy",
  "d",
  "points",
  "pathLength",
  "viewBox",
  "transform",
  "gradientTransform",
  "patternTransform",
  "fill",
  "stroke",
  "color",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-miterlimit",
  "stroke-linecap",
  "stroke-linejoin",
  "fill-rule",
  "clip-rule",
  "font-size",
  "font-weight",
  "letter-spacing",
  "word-spacing",
  "text-anchor",
  "textLength",
  "startOffset",
  "rotate",
  "visibility",
  "display",
  "offset",
  "stop-color",
  "stop-opacity",
  "flood-color",
  "flood-opacity",
  "lighting-color",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "orient",
  "fx",
  "fy",
  "fr",
  "stdDeviation",
  "baseFrequency",
  "scale",
  "radius",
  "surfaceScale",
  "diffuseConstant",
  "specularConstant",
  "specularExponent",
  "azimuth",
  "elevation",
  "z",
  "pointsAtX",
  "pointsAtY",
  "pointsAtZ",
  "limitingConeAngle",
  "k1",
  "k2",
  "k3",
  "k4",
  "amplitude",
  "exponent",
  "intercept",
  "slope",
  "bias",
  "divisor",
  "kernelMatrix",
  "tableValues",
  "seed",
];

const FILTER_REGION: readonly string[] = [
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDropShadow",
  "feFlood",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMorphology",
  "feOffset",
  "feSpecularLighting",
  "feTile",
  "feTurbulence",
];

const FILTER_INPUT: readonly string[] = [
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDropShadow",
  "feGaussianBlur",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "feSpecularLighting",
  "feTile",
];

const PRESENTATION: readonly (readonly [string, Kind])[] = [
  ["fill", "paint"],
  ["stroke", "paint"],
  ["color", "color"],
  ["opacity", "opacity"],
  ["fill-opacity", "opacity"],
  ["stroke-opacity", "opacity"],
  ["stroke-width", "positive-length"],
  ["stroke-dashoffset", "length"],
  ["stroke-miterlimit", "nonnegative"],
  ["stroke-dasharray", "dasharray"],
  ["stroke-linecap", enumeration("butt|round|square|inherit")],
  ["stroke-linejoin", enumeration("miter|miter-clip|round|bevel|arcs|inherit")],
  ["fill-rule", enumeration("nonzero|evenodd|inherit")],
  ["clip-rule", enumeration("nonzero|evenodd|inherit")],
  ["clip-path", "url"],
  ["mask", "url"],
  ["filter", "url"],
  ["clip", "clip"],
  ["marker-start", "url"],
  ["marker-mid", "url"],
  ["marker-end", "url"],
  ["transform", "transform"],
  ["transform-origin", "lengths"],
  ["font-family", "font-family"],
  ["font-size", "font-size"],
  ["font-size-adjust", "nonnegative"],
  ["font-weight", "font-weight"],
  ["font-style", enumeration("normal|italic|oblique|inherit")],
  ["font-variant", enumeration("normal|small-caps|inherit")],
  [
    "font-stretch",
    enumeration(
      "normal|ultra-condensed|extra-condensed|condensed|semi-condensed|semi-expanded|expanded|extra-expanded|ultra-expanded|inherit",
    ),
  ],
  ["letter-spacing", "spacing"],
  ["word-spacing", "spacing"],
  ["text-anchor", enumeration("start|middle|end|inherit")],
  [
    "dominant-baseline",
    enumeration(
      "auto|alphabetic|ideographic|hanging|mathematical|central|middle|text-after-edge|text-before-edge|use-script|no-change|reset-size|inherit",
    ),
  ],
  [
    "alignment-baseline",
    enumeration(
      "auto|baseline|before-edge|text-before-edge|middle|central|after-edge|text-after-edge|ideographic|alphabetic|hanging|mathematical|inherit",
    ),
  ],
  ["baseline-shift", "baseline-shift"],
  ["text-decoration", enumeration("none|underline|overline|line-through|inherit")],
  ["direction", enumeration("ltr|rtl|inherit")],
  [
    "unicode-bidi",
    enumeration("normal|embed|bidi-override|isolate|isolate-override|plaintext|inherit"),
  ],
  [
    "writing-mode",
    enumeration("horizontal-tb|vertical-rl|vertical-lr|lr|rl|tb|lr-tb|rl-tb|tb-rl|inherit"),
  ],
  ["glyph-orientation-horizontal", "angle"],
  ["glyph-orientation-vertical", "angle"],
  ["visibility", enumeration("visible|hidden|collapse|inherit")],
  ["display", enumeration("inline|block|none|contents|inherit")],
  ["overflow", enumeration("visible|hidden|scroll|auto|inherit")],
  [
    "pointer-events",
    enumeration(
      "none|auto|visiblePainted|visibleFill|visibleStroke|visible|painted|fill|stroke|all|bounding-box|inherit",
    ),
  ],
  ["vector-effect", enumeration("none|non-scaling-stroke")],
  [
    "paint-order",
    enumeration(
      "normal|fill|stroke|markers|fill stroke|fill markers|stroke fill|stroke markers|markers fill|markers stroke|fill stroke markers|fill markers stroke|stroke fill markers|stroke markers fill|markers fill stroke|markers stroke fill",
    ),
  ],
  ["shape-rendering", enumeration("auto|optimizeSpeed|crispEdges|geometricPrecision|inherit")],
  [
    "text-rendering",
    enumeration("auto|optimizeSpeed|optimizeLegibility|geometricPrecision|inherit"),
  ],
  [
    "image-rendering",
    enumeration("auto|optimizeSpeed|optimizeQuality|smooth|crisp-edges|pixelated|inherit"),
  ],
  ["color-interpolation", enumeration("auto|sRGB|linearRGB|inherit")],
  ["color-interpolation-filters", enumeration("auto|sRGB|linearRGB|inherit")],
  ["stop-color", "color"],
  ["stop-opacity", "opacity"],
  ["flood-color", "color"],
  ["flood-opacity", "opacity"],
  ["lighting-color", "color"],
  ["mask-type", enumeration("luminance|alpha")],
];

export function animation(element: string): boolean {
  return (
    element === "animate" ||
    element === "animateTransform" ||
    element === "animateMotion" ||
    element === "set"
  );
}

type Rule = readonly [
  kind: Kind,
  ...alternatives: (readonly [readonly string[], readonly string[]])[],
];

const GRADIENTS = ["linearGradient", "radialGradient"];
const SHAPE_BOX = ["svg", "use", "rect", "pattern", "mask", "filter"];
const FUNCTIONS = ["feFuncA", "feFuncB", "feFuncG", "feFuncR"];
const UNITS = enumeration("userSpaceOnUse|objectBoundingBox");
const EDGE_MODE = enumeration("duplicate|wrap|none");

const ELEMENT_RULES: readonly Rule[] = [
  ["text", [["svg"], ["version", "baseProfile"]]],
  ["positive-numbers", [["filter"], ["filterRes"]]],
  ["view-box", [["svg", "symbol", "view", "marker", "pattern"], ["viewBox"]]],
  [
    "aspect-ratio",
    [["svg", "symbol", "view", "marker", "pattern", "feImage"], ["preserveAspectRatio"]],
  ],
  ["length", [SHAPE_BOX, ["x", "y"]]],
  ["positive-length", [SHAPE_BOX, ["width", "height"]]],
  ["positive-length", [["rect"], ["rx", "ry"]], [["ellipse"], ["rx", "ry"]]],
  [
    "length",
    [
      ["circle", "ellipse", "radialGradient"],
      ["cx", "cy"],
    ],
  ],
  ["positive-length", [["circle", "radialGradient"], ["r"]], [["radialGradient"], ["fr"]]],
  ["length", [["radialGradient"], ["fx", "fy"]]],
  [
    "length",
    [
      ["line", "linearGradient"],
      ["x1", "y1", "x2", "y2"],
    ],
  ],
  ["points", [["polygon", "polyline"], ["points"]]],
  ["path", [["path"], ["d"]]],
  [
    "nonnegative",
    [["path", "rect", "circle", "ellipse", "line", "polygon", "polyline"], ["pathLength"]],
  ],
  [
    "lengths",
    [
      ["text", "tspan"],
      ["x", "y", "dx", "dy"],
    ],
  ],
  ["numbers", [["text", "tspan"], ["rotate"]]],
  ["positive-length", [["text", "tspan", "textPath"], ["textLength"]]],
  [enumeration("spacing|spacingAndGlyphs"), [["text", "tspan", "textPath"], ["lengthAdjust"]]],
  ["length", [["textPath"], ["startOffset"]]],
  [enumeration("align|stretch"), [["textPath"], ["method"]]],
  [enumeration("auto|exact"), [["textPath"], ["spacing"]]],
  [enumeration("left|right"), [["textPath"], ["side"]]],
  ["path", [["textPath"], ["path"]]],
  [
    "href",
    [
      ["a", "use", "textPath", "mpath", "linearGradient", "radialGradient", "pattern", "feImage"],
      ["href"],
    ],
  ],
  [enumeration("_self"), [["a"], ["target"]]],
  [
    UNITS,
    [GRADIENTS, ["gradientUnits"]],
    [["pattern"], ["patternUnits", "patternContentUnits"]],
    [["clipPath"], ["clipPathUnits"]],
    [["mask"], ["maskUnits", "maskContentUnits"]],
    [["filter"], ["filterUnits", "primitiveUnits"]],
  ],
  ["transform", [GRADIENTS, ["gradientTransform"]], [["pattern"], ["patternTransform"]]],
  [enumeration("pad|reflect|repeat"), [GRADIENTS, ["spreadMethod"]]],
  ["positive-length", [["stop"], ["offset"]]],
  ["positive-length", [["marker"], ["markerWidth", "markerHeight"]]],
  [
    "length",
    [
      ["marker", "symbol"],
      ["refX", "refY"],
    ],
  ],
  [enumeration("strokeWidth|userSpaceOnUse"), [["marker"], ["markerUnits"]]],
  ["orient", [["marker"], ["orient"]]],
  ["length", [FILTER_REGION, ["x", "y", "width", "height"]]],
  ["identifier", [FILTER_INPUT, ["in"]]],
  ["identifier", [["feBlend", "feComposite", "feDisplacementMap"], ["in2"]]],
  ["identifier", [FILTER_REGION, ["result"]]],
  [
    enumeration(
      "normal|multiply|screen|darken|lighten|overlay|color-dodge|color-burn|hard-light|soft-light|difference|exclusion|hue|saturation|color|luminosity",
    ),
    [["feBlend"], ["mode"]],
  ],
  [enumeration("matrix|saturate|hueRotate|luminanceToAlpha"), [["feColorMatrix"], ["type"]]],
  ["numbers", [["feColorMatrix"], ["values"]]],
  [enumeration("over|in|out|atop|xor|arithmetic|lighter"), [["feComposite"], ["operator"]]],
  ["number", [["feComposite"], ["k1", "k2", "k3", "k4"]]],
  ["positive-numbers", [["feConvolveMatrix"], ["order"]]],
  ["numbers", [["feConvolveMatrix"], ["kernelMatrix"]]],
  ["number", [["feConvolveMatrix"], ["divisor", "bias"]]],
  ["integer", [["feConvolveMatrix"], ["targetX", "targetY"]]],
  [EDGE_MODE, [["feConvolveMatrix"], ["edgeMode"]], [["feGaussianBlur"], ["edgeMode"]]],
  [enumeration("true|false"), [["feConvolveMatrix"], ["preserveAlpha"]]],
  [
    "positive-numbers",
    [["feConvolveMatrix", "feDiffuseLighting", "feSpecularLighting"], ["kernelUnitLength"]],
  ],
  ["number", [["feDiffuseLighting", "feSpecularLighting"], ["surfaceScale"]]],
  [
    "nonnegative",
    [["feDiffuseLighting"], ["diffuseConstant"]],
    [["feSpecularLighting"], ["specularConstant", "specularExponent"]],
  ],
  ["number", [["feDisplacementMap"], ["scale"]]],
  [enumeration("R|G|B|A"), [["feDisplacementMap"], ["xChannelSelector", "yChannelSelector"]]],
  ["number", [["feDistantLight"], ["azimuth", "elevation"]]],
  [
    "number",
    [
      ["fePointLight", "feSpotLight"],
      ["x", "y", "z"],
    ],
  ],
  [
    "number",
    [
      ["feSpotLight"],
      ["pointsAtX", "pointsAtY", "pointsAtZ", "specularExponent", "limitingConeAngle"],
    ],
  ],
  [
    "number",
    [
      ["feDropShadow", "feOffset"],
      ["dx", "dy"],
    ],
  ],
  ["positive-numbers", [["feDropShadow", "feGaussianBlur"], ["stdDeviation"]]],
  [enumeration("erode|dilate"), [["feMorphology"], ["operator"]]],
  ["positive-numbers", [["feMorphology"], ["radius"]]],
  ["positive-numbers", [["feTurbulence"], ["baseFrequency"]]],
  ["positive-integer", [["feTurbulence"], ["numOctaves"]]],
  ["number", [["feTurbulence"], ["seed"]]],
  [enumeration("stitch|noStitch"), [["feTurbulence"], ["stitchTiles"]]],
  [enumeration("fractalNoise|turbulence"), [["feTurbulence"], ["type"]]],
  [enumeration("identity|table|discrete|linear|gamma"), [FUNCTIONS, ["type"]]],
  ["numbers", [FUNCTIONS, ["tableValues"]]],
  ["number", [FUNCTIONS, ["slope", "intercept", "amplitude", "exponent", "offset"]]],
];

function commonKind(name: string): Kind | null {
  switch (name) {
    case "id":
      return "id";
    case "class":
    case "lang":
    case "systemLanguage":
    case "role":
    case "requiredFeatures":
    case "requiredExtensions":
      return "text";
    case "externalResourcesRequired":
      return enumeration("true|false");
    case "focusable":
      return enumeration("true|false|auto");
    case "tabindex":
      return "integer";
    case "aria-label":
      return "text";
    case "aria-labelledby":
    case "aria-describedby":
      return "id-list";
    case "aria-hidden":
      return enumeration("true|false");
    default:
      return null;
  }
}

function animationKind(element: string, name: string): Kind | null {
  switch (name) {
    case "href":
      return "href";
    case "attributeName":
      return element !== "animateMotion" ? "attribute-name" : null;
    case "attributeType":
      return element !== "animateMotion" ? enumeration("auto|CSS|XML") : null;
    case "begin":
    case "end":
      return "timing";
    case "dur":
    case "min":
    case "max":
    case "repeatDur":
      return "clock";
    case "repeatCount":
      return "repeat";
    case "fill":
      return enumeration("freeze|remove");
    case "restart":
      return enumeration("always|whenNotActive|never");
    case "calcMode":
      return element !== "set" ? enumeration("discrete|linear|paced|spline") : null;
    case "additive":
      return element !== "set" ? enumeration("replace|sum") : null;
    case "accumulate":
      return element !== "set" ? enumeration("none|sum") : null;
    case "keyTimes":
    case "keyPoints":
      return element !== "set" ? "key-times" : null;
    case "keySplines":
      return element !== "set" ? "key-splines" : null;
    case "from":
    case "by":
      return element !== "set" ? "animated-value" : null;
    case "to":
      return "animated-value";
    case "values":
      return element !== "set" ? "animated-values" : null;
    case "type":
      return element === "animateTransform"
        ? enumeration("translate|scale|rotate|skewX|skewY")
        : null;
    case "path":
      return element === "animateMotion" ? "path" : null;
    case "rotate":
      return element === "animateMotion" ? "motion-rotate" : null;
    case "origin":
      return element === "animateMotion" ? enumeration("default") : null;
    default:
      return null;
  }
}

export function kind(element: string, name: string): Kind | null {
  const common = commonKind(name);
  if (common !== null) return common;
  if (animation(element)) return animationKind(element, name);
  const presentation = PRESENTATION.find(([attribute]) => attribute === name);
  if (presentation !== undefined) return presentation[1];
  for (const [result, ...alternatives] of ELEMENT_RULES) {
    for (const [elements, names] of alternatives) {
      if (elements.includes(element) && names.includes(name)) return result;
    }
  }
  return null;
}
