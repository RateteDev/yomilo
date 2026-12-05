import { characterCount, trim } from "../text.ts";
import {
  animationAttributeName,
  animationKind,
  animationValue,
  attributeKind,
  attributeName,
  collectIds,
  type Ids,
} from "./attributes.ts";
import { normalize } from "./normalize.ts";
import { animation, ELEMENTS, type Kind } from "./policy.ts";
import type { SvgCheck, SvgProblem, ValidatedSvg } from "./types.ts";
import { expected, references, syncbase, valid } from "./value.ts";
import {
  attribute,
  expandedAttribute,
  parseXml,
  SVG_NAMESPACE,
  XLINK_NAMESPACE,
  type XmlAttribute,
  type XmlElement,
  XmlError,
} from "./xml.ts";

const ALLOWED_ELEMENTS: ReadonlySet<string> = new Set(ELEMENTS);

interface Problem {
  readonly start: number;
  readonly end: number;
  readonly message: string;
}

class Rejection extends Error {
  constructor(readonly problem: Problem) {
    super(problem.message);
  }
}

class Problems {
  readonly values: Problem[] = [];
  private readonly seen = new Set<string>();

  get length(): number {
    return this.values.length;
  }

  push(problem: Problem): void {
    const key = JSON.stringify([problem.start, problem.end, problem.message]);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.values.push(problem);
  }

  located(text: string): SvgProblem[] {
    const sorted = [...this.values].sort((a, b) => a.start - b.start);
    const lineStarts = [0];
    let i = 0;
    while (i < text.length) {
      const code = text.charCodeAt(i);
      if (code === 0x0d) {
        if (text.charCodeAt(i + 1) === 0x0a) i += 1;
        lineStarts.push(i + 1);
      } else if (code === 0x0a) {
        lineStarts.push(i + 1);
      }
      i += 1;
    }
    return sorted.map((problem) => {
      let low = 0;
      let high = lineStarts.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if ((lineStarts[middle] as number) <= problem.start) low = middle + 1;
        else high = middle;
      }
      const line = low - 1;
      return {
        message: problem.message,
        line: line + 1,
        column: characterCount(text.slice(lineStarts[line] as number, problem.start)) + 1,
      };
    });
  }
}

function unsafeSvg(start: number, end: number, message: string): Problem {
  return { start, end, message };
}

function rejectProlog(text: string): void {
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("<!--", i)) {
      const close = text.indexOf("-->", i + 4);
      if (close < 0) break;
      i = close + 3;
    } else if (text.startsWith("<![CDATA[", i)) {
      const close = text.indexOf("]]>", i);
      if (close < 0) break;
      i = close + 3;
    } else if (text.startsWith("<?", i) || text.startsWith("<!DOCTYPE", i)) {
      throw new Rejection(unsafeSvg(i, i + 2, "DTD and processing instructions are not allowed"));
    } else if (text.charAt(i) === "<") {
      let quote: string | null = null;
      i += 1;
      while (i < text.length) {
        const ch = text.charAt(i);
        i += 1;
        if (quote !== null && ch === quote) quote = null;
        else if (quote === null && (ch === "'" || ch === '"')) quote = ch;
        else if (quote === null && ch === ">") break;
      }
    } else {
      i += 1;
    }
  }
}

function attributeError(
  element: XmlElement,
  candidate: XmlAttribute,
  qualified: string,
  reason: string,
  problems: Problems,
): void {
  const examples = animation(element.name)
    ? "attributeName, values, from, to, dur, begin, end, repeatCount"
    : "id, fill, stroke, opacity, transform, font-size; geometry and filter attributes are element-specific";
  problems.push(
    unsafeSvg(
      candidate.start,
      candidate.end,
      `SVG element ${JSON.stringify(element.name)}, attribute ${JSON.stringify(qualified)}, value ${JSON.stringify(candidate.value)}: ${reason}. Allowed examples: ${examples}`,
    ),
  );
}

function requiredAttributes(element: string): readonly string[] {
  switch (element) {
    case "animateTransform":
      return ["attributeName", "type"];
    case "animate":
    case "set":
      return ["attributeName"];
    default:
      return [];
  }
}

function validate(body: string, problems: Problems): ValidatedSvg | null {
  rejectProlog(body);
  let document: ReturnType<typeof parseXml>;
  try {
    document = parseXml(body);
  } catch (error) {
    if (!(error instanceof XmlError)) throw error;
    throw new Rejection(unsafeSvg(0, body.length, `Invalid SVG XML: ${error.message}`));
  }
  const root = document.root;
  if (root.name !== "svg") {
    throw new Rejection(
      unsafeSvg(
        root.start,
        root.end,
        `SVG root element ${JSON.stringify(root.name)} is not allowed; expected svg`,
      ),
    );
  }
  const before = problems.length;
  const ids = collectIds(document);
  const elements = new Set<string>();
  const attributes = new Set<string>();
  let blockedEnd = 0;
  for (const node of document.elements) {
    if (node.start < blockedEnd) continue;
    const element = node.name;
    if (
      !ALLOWED_ELEMENTS.has(element) ||
      !(node.namespace === null || node.namespace === "" || node.namespace === SVG_NAMESPACE)
    ) {
      const examples = ELEMENTS.slice(0, 16).join(", ");
      problems.push(
        unsafeSvg(
          node.start,
          node.end,
          `SVG element ${JSON.stringify(element)} ${node.namespace === null ? "without a namespace" : `with namespace ${JSON.stringify(node.namespace)}`} is not allowed. Allowed examples: ${examples}`,
        ),
      );
      blockedEnd = node.end;
      continue;
    }
    elements.add(element);
    if (element === "animateMotion") attributes.add("transform");
    if (animation(element)) {
      for (const required of requiredAttributes(element)) {
        if (attribute(node, required) === undefined) {
          problems.push(
            unsafeSvg(
              node.start,
              node.end,
              `Element ${JSON.stringify(element)} requires attribute ${JSON.stringify(required)}; safe animation targets include opacity, x, y, fill, and transform`,
            ),
          );
        }
      }
    }
    for (const candidate of node.attributes) {
      checkAttribute(body, node, candidate, ids, problems, attributes);
    }
    if (
      element === "animateMotion" &&
      attribute(node, "href") === undefined &&
      expandedAttribute(node, XLINK_NAMESPACE, "href") === undefined &&
      !animationKind(node, ids).ok
    ) {
      problems.push(
        unsafeSvg(
          node.start,
          node.end,
          "animateMotion cannot modify its animation parent; target must be a drawing element",
        ),
      );
    }
  }
  if (problems.length !== before) return null;
  const normalized = normalize(body, document);
  for (const name of normalized.namespaces) attributes.add(name);
  return {
    source: normalized.source
      .replaceAll("\r\n", "\n")
      .replaceAll("\r", "\n")
      .replace(/^[ \t\n]+|[ \t\n]+$/g, ""),
    elementNames: [...elements].sort(),
    attributeNames: [...attributes].sort(),
  };
}

function checkAttribute(
  body: string,
  node: XmlElement,
  candidate: XmlAttribute,
  ids: Ids,
  problems: Problems,
  attributes: Set<string>,
): void {
  const element = node.name;
  const qualified = body.slice(candidate.start, candidate.qnameEnd);
  const kind = attributeKind(node, candidate);
  if (kind === null) {
    attributeError(
      node,
      candidate,
      qualified,
      "attribute is not in the element allowlist",
      problems,
    );
    return;
  }
  attributes.add(attributeName(candidate));
  const value = kind === "id" ? candidate.value : trim(candidate.value);
  let reason: string | null = null;
  if (kind === "attribute-name") {
    const result = animationKind(node, ids);
    if (!result.ok) reason = result.reason;
  } else if (kind === "animated-value" || kind === "animated-values") {
    const skipped =
      !animationKind(node, ids).ok ||
      (element === "animateTransform" && attribute(node, "type") === undefined);
    if (!skipped) {
      const accepted =
        kind === "animated-values"
          ? value.split(";").every((part) => animationValue(node, trim(part), ids))
          : animationValue(node, value, ids);
      if (!accepted) {
        reason =
          "animation value must match the safe target attribute grammar; references must remain local #id or url(#id)";
      }
    }
  } else if (!valid(kind, value)) {
    reason = `value is outside the allowed grammar; expected ${expected(kind)}`;
  }
  if (reason !== null) {
    attributeError(node, candidate, qualified, reason, problems);
    return;
  }
  if (kind === "attribute-name") {
    attributes.add(animationAttributeName(node) as string);
  }
  if (candidate.namespace === null && candidate.name === "id") {
    const previous = ids.get(value);
    if (previous !== undefined && previous !== node) {
      problems.push(
        unsafeSvg(
          candidate.start,
          candidate.end,
          `Duplicate id=${JSON.stringify(value)} on element ${JSON.stringify(element)}; IDs must be unique within one SVG`,
        ),
      );
    }
  }
  let referenceKind: Kind | null = kind;
  if (kind === "animated-value" || kind === "animated-values") {
    const result = animationKind(node, ids);
    referenceKind = result.ok ? result.kind : null;
  }
  let found: string[] = [];
  if (referenceKind !== null) {
    const resolved = referenceKind;
    found =
      kind === "animated-values"
        ? value.split(";").flatMap((part) => references(resolved, trim(part)))
        : references(resolved, value);
  }
  for (const reference of found) {
    const target = ids.get(reference);
    if (target === undefined) {
      attributeError(
        node,
        candidate,
        qualified,
        `reference #${reference} is undefined in this SVG`,
        problems,
      );
      continue;
    }
    if (
      (element === "mpath" || element === "textPath") &&
      kind === "href" &&
      target.name !== "path"
    ) {
      attributeError(
        node,
        candidate,
        qualified,
        "reference must identify a path element",
        problems,
      );
    }
    if (kind === "timing" && syncbase(value, reference) && !animation(target.name)) {
      attributeError(
        node,
        candidate,
        qualified,
        "syncbase reference must identify an animation element",
        problems,
      );
    }
    if (
      animation(element) &&
      kind === "href" &&
      (animation(target.name) || target.name === "mpath")
    ) {
      attributeError(
        node,
        candidate,
        qualified,
        "animations cannot modify other animation elements",
        problems,
      );
    }
  }
}

export function checkSvg(input: string): SvgCheck {
  const problems = new Problems();
  try {
    const svg = validate(input, problems);
    if (svg !== null) return { type: "valid", svg };
  } catch (error) {
    if (!(error instanceof Rejection)) throw error;
    problems.push(error.problem);
  }
  return { type: "invalid", problems: problems.located(input) };
}
