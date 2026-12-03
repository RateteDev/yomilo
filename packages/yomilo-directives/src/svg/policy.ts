export type SimpleKind =
  | "Id"
  | "Identifier"
  | "IdList"
  | "Text"
  | "Number"
  | "Nonnegative"
  | "Integer"
  | "PositiveInteger"
  | "Length"
  | "PositiveLength"
  | "Lengths"
  | "Numbers"
  | "PositiveNumbers"
  | "Points"
  | "Path"
  | "Transform"
  | "ViewBox"
  | "AspectRatio"
  | "Color"
  | "Paint"
  | "FontFamily"
  | "FontSize"
  | "FontWeight"
  | "Opacity"
  | "Angle"
  | "Orient"
  | "MotionRotate"
  | "Dasharray"
  | "Spacing"
  | "BaselineShift"
  | "Clip"
  | "Href"
  | "Url"
  | "Timing"
  | "Clock"
  | "Repeat"
  | "KeyTimes"
  | "KeySplines"
  | "AttributeName"
  | "AnimatedValue"
  | "AnimatedValues";

export interface EnumKind {
  readonly enum: string;
}

export type Kind = SimpleKind | EnumKind;

export function enumeration(values: string): EnumKind {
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
  ["fill", "Paint"],
  ["stroke", "Paint"],
  ["color", "Color"],
  ["opacity", "Opacity"],
  ["fill-opacity", "Opacity"],
  ["stroke-opacity", "Opacity"],
  ["stroke-width", "PositiveLength"],
  ["stroke-dashoffset", "Length"],
  ["stroke-miterlimit", "Nonnegative"],
  ["stroke-dasharray", "Dasharray"],
  ["stroke-linecap", enumeration("butt|round|square|inherit")],
  ["stroke-linejoin", enumeration("miter|miter-clip|round|bevel|arcs|inherit")],
  ["fill-rule", enumeration("nonzero|evenodd|inherit")],
  ["clip-rule", enumeration("nonzero|evenodd|inherit")],
  ["clip-path", "Url"],
  ["mask", "Url"],
  ["filter", "Url"],
  ["clip", "Clip"],
  ["marker-start", "Url"],
  ["marker-mid", "Url"],
  ["marker-end", "Url"],
  ["transform", "Transform"],
  ["transform-origin", "Lengths"],
  ["font-family", "FontFamily"],
  ["font-size", "FontSize"],
  ["font-size-adjust", "Nonnegative"],
  ["font-weight", "FontWeight"],
  ["font-style", enumeration("normal|italic|oblique|inherit")],
  ["font-variant", enumeration("normal|small-caps|inherit")],
  [
    "font-stretch",
    enumeration(
      "normal|ultra-condensed|extra-condensed|condensed|semi-condensed|semi-expanded|expanded|extra-expanded|ultra-expanded|inherit",
    ),
  ],
  ["letter-spacing", "Spacing"],
  ["word-spacing", "Spacing"],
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
  ["baseline-shift", "BaselineShift"],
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
  ["glyph-orientation-horizontal", "Angle"],
  ["glyph-orientation-vertical", "Angle"],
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
  ["stop-color", "Color"],
  ["stop-opacity", "Opacity"],
  ["flood-color", "Color"],
  ["flood-opacity", "Opacity"],
  ["lighting-color", "Color"],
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
  ["Text", [["svg"], ["version", "baseProfile"]]],
  ["PositiveNumbers", [["filter"], ["filterRes"]]],
  ["ViewBox", [["svg", "symbol", "view", "marker", "pattern"], ["viewBox"]]],
  [
    "AspectRatio",
    [["svg", "symbol", "view", "marker", "pattern", "feImage"], ["preserveAspectRatio"]],
  ],
  ["Length", [SHAPE_BOX, ["x", "y"]]],
  ["PositiveLength", [SHAPE_BOX, ["width", "height"]]],
  ["PositiveLength", [["rect"], ["rx", "ry"]], [["ellipse"], ["rx", "ry"]]],
  [
    "Length",
    [
      ["circle", "ellipse", "radialGradient"],
      ["cx", "cy"],
    ],
  ],
  ["PositiveLength", [["circle", "radialGradient"], ["r"]], [["radialGradient"], ["fr"]]],
  ["Length", [["radialGradient"], ["fx", "fy"]]],
  [
    "Length",
    [
      ["line", "linearGradient"],
      ["x1", "y1", "x2", "y2"],
    ],
  ],
  ["Points", [["polygon", "polyline"], ["points"]]],
  ["Path", [["path"], ["d"]]],
  [
    "Nonnegative",
    [["path", "rect", "circle", "ellipse", "line", "polygon", "polyline"], ["pathLength"]],
  ],
  [
    "Lengths",
    [
      ["text", "tspan"],
      ["x", "y", "dx", "dy"],
    ],
  ],
  ["Numbers", [["text", "tspan"], ["rotate"]]],
  ["PositiveLength", [["text", "tspan", "textPath"], ["textLength"]]],
  [enumeration("spacing|spacingAndGlyphs"), [["text", "tspan", "textPath"], ["lengthAdjust"]]],
  ["Length", [["textPath"], ["startOffset"]]],
  [enumeration("align|stretch"), [["textPath"], ["method"]]],
  [enumeration("auto|exact"), [["textPath"], ["spacing"]]],
  [enumeration("left|right"), [["textPath"], ["side"]]],
  ["Path", [["textPath"], ["path"]]],
  [
    "Href",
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
  ["Transform", [GRADIENTS, ["gradientTransform"]], [["pattern"], ["patternTransform"]]],
  [enumeration("pad|reflect|repeat"), [GRADIENTS, ["spreadMethod"]]],
  ["PositiveLength", [["stop"], ["offset"]]],
  ["PositiveLength", [["marker"], ["markerWidth", "markerHeight"]]],
  [
    "Length",
    [
      ["marker", "symbol"],
      ["refX", "refY"],
    ],
  ],
  [enumeration("strokeWidth|userSpaceOnUse"), [["marker"], ["markerUnits"]]],
  ["Orient", [["marker"], ["orient"]]],
  ["Length", [FILTER_REGION, ["x", "y", "width", "height"]]],
  ["Identifier", [FILTER_INPUT, ["in"]]],
  ["Identifier", [["feBlend", "feComposite", "feDisplacementMap"], ["in2"]]],
  ["Identifier", [FILTER_REGION, ["result"]]],
  [
    enumeration(
      "normal|multiply|screen|darken|lighten|overlay|color-dodge|color-burn|hard-light|soft-light|difference|exclusion|hue|saturation|color|luminosity",
    ),
    [["feBlend"], ["mode"]],
  ],
  [enumeration("matrix|saturate|hueRotate|luminanceToAlpha"), [["feColorMatrix"], ["type"]]],
  ["Numbers", [["feColorMatrix"], ["values"]]],
  [enumeration("over|in|out|atop|xor|arithmetic|lighter"), [["feComposite"], ["operator"]]],
  ["Number", [["feComposite"], ["k1", "k2", "k3", "k4"]]],
  ["PositiveNumbers", [["feConvolveMatrix"], ["order"]]],
  ["Numbers", [["feConvolveMatrix"], ["kernelMatrix"]]],
  ["Number", [["feConvolveMatrix"], ["divisor", "bias"]]],
  ["Integer", [["feConvolveMatrix"], ["targetX", "targetY"]]],
  [EDGE_MODE, [["feConvolveMatrix"], ["edgeMode"]], [["feGaussianBlur"], ["edgeMode"]]],
  [enumeration("true|false"), [["feConvolveMatrix"], ["preserveAlpha"]]],
  [
    "PositiveNumbers",
    [["feConvolveMatrix", "feDiffuseLighting", "feSpecularLighting"], ["kernelUnitLength"]],
  ],
  ["Number", [["feDiffuseLighting", "feSpecularLighting"], ["surfaceScale"]]],
  [
    "Nonnegative",
    [["feDiffuseLighting"], ["diffuseConstant"]],
    [["feSpecularLighting"], ["specularConstant", "specularExponent"]],
  ],
  ["Number", [["feDisplacementMap"], ["scale"]]],
  [enumeration("R|G|B|A"), [["feDisplacementMap"], ["xChannelSelector", "yChannelSelector"]]],
  ["Number", [["feDistantLight"], ["azimuth", "elevation"]]],
  [
    "Number",
    [
      ["fePointLight", "feSpotLight"],
      ["x", "y", "z"],
    ],
  ],
  [
    "Number",
    [
      ["feSpotLight"],
      ["pointsAtX", "pointsAtY", "pointsAtZ", "specularExponent", "limitingConeAngle"],
    ],
  ],
  [
    "Number",
    [
      ["feDropShadow", "feOffset"],
      ["dx", "dy"],
    ],
  ],
  ["PositiveNumbers", [["feDropShadow", "feGaussianBlur"], ["stdDeviation"]]],
  [enumeration("erode|dilate"), [["feMorphology"], ["operator"]]],
  ["PositiveNumbers", [["feMorphology"], ["radius"]]],
  ["PositiveNumbers", [["feTurbulence"], ["baseFrequency"]]],
  ["PositiveInteger", [["feTurbulence"], ["numOctaves"]]],
  ["Number", [["feTurbulence"], ["seed"]]],
  [enumeration("stitch|noStitch"), [["feTurbulence"], ["stitchTiles"]]],
  [enumeration("fractalNoise|turbulence"), [["feTurbulence"], ["type"]]],
  [enumeration("identity|table|discrete|linear|gamma"), [FUNCTIONS, ["type"]]],
  ["Numbers", [FUNCTIONS, ["tableValues"]]],
  ["Number", [FUNCTIONS, ["slope", "intercept", "amplitude", "exponent", "offset"]]],
];

function commonKind(name: string): Kind | null {
  switch (name) {
    case "id":
      return "Id";
    case "class":
    case "lang":
    case "systemLanguage":
    case "role":
    case "requiredFeatures":
    case "requiredExtensions":
      return "Text";
    case "externalResourcesRequired":
      return enumeration("true|false");
    case "focusable":
      return enumeration("true|false|auto");
    case "tabindex":
      return "Integer";
    case "aria-label":
      return "Text";
    case "aria-labelledby":
    case "aria-describedby":
      return "IdList";
    case "aria-hidden":
      return enumeration("true|false");
    default:
      return null;
  }
}

function animationKind(element: string, name: string): Kind | null {
  switch (name) {
    case "href":
      return "Href";
    case "attributeName":
      return element !== "animateMotion" ? "AttributeName" : null;
    case "attributeType":
      return element !== "animateMotion" ? enumeration("auto|CSS|XML") : null;
    case "begin":
    case "end":
      return "Timing";
    case "dur":
    case "min":
    case "max":
    case "repeatDur":
      return "Clock";
    case "repeatCount":
      return "Repeat";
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
      return element !== "set" ? "KeyTimes" : null;
    case "keySplines":
      return element !== "set" ? "KeySplines" : null;
    case "from":
    case "by":
      return element !== "set" ? "AnimatedValue" : null;
    case "to":
      return "AnimatedValue";
    case "values":
      return element !== "set" ? "AnimatedValues" : null;
    case "type":
      return element === "animateTransform"
        ? enumeration("translate|scale|rotate|skewX|skewY")
        : null;
    case "path":
      return element === "animateMotion" ? "Path" : null;
    case "rotate":
      return element === "animateMotion" ? "MotionRotate" : null;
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
