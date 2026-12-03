import { isAsciiDigit } from "./text.ts";
import type {
  AttributeValue,
  BlockNode,
  CodeBlock,
  Frontmatter,
  InlineNode,
  List,
  TableRow,
} from "./types.ts";

export interface StructuredDocument {
  frontmatter: Frontmatter | null;
  blocks: BlockNode[];
}

export function formatDocument(document: StructuredDocument): string {
  const parts: string[] = [];
  if (document.frontmatter !== null) {
    const marker = document.frontmatter.format === "yaml" ? "---" : "+++";
    parts.push(`${marker}\n${document.frontmatter.value}\n${marker}`);
  }
  for (const block of document.blocks) parts.push(blockText(block));
  return parts.length === 0 ? "" : `${parts.join("\n\n")}\n`;
}

function blocksText(blocks: readonly BlockNode[]): string {
  return blocks.map(blockText).join("\n\n");
}

function blockText(block: BlockNode): string {
  switch (block.kind) {
    case "heading": {
      const heading = block.value;
      const fold = heading.fold === "none" ? "" : heading.fold === "initially-closed" ? "> " : "v ";
      let content = inlines(heading.content, false, false);
      if (heading.level === "h3" && heading.fold === "none" && content.startsWith("v ")) {
        content = `&#118;${content.slice(1)}`;
      }
      return `${"#".repeat(Number(heading.level.slice(1)))} ${fold}${content}`;
    }
    case "paragraph":
      return inlines(block.value.content, false, true);
    case "list":
      return listText(block.value);
    case "quote":
      return blocksText(block.value.blocks)
        .split("\n")
        .map((line) => (line === "" ? ">" : `> ${line}`))
        .join("\n");
    case "code":
      return codeText(block.value, null);
    case "table": {
      const table = block.value;
      const rows = [rowText(table.header)];
      rows.push(
        `| ${table.align
          .map((align) =>
            align === "unspecified"
              ? "---"
              : align === "left"
                ? ":---"
                : align === "center"
                  ? ":---:"
                  : "---:",
          )
          .join(" | ")} |`,
      );
      for (const row of table.rows) rows.push(rowText(row));
      return rows.join("\n");
    }
    case "thematic-break":
      return "---";
    case "directive": {
      const directive = block.value;
      const attributes: string[] = [];
      for (const attribute of directive.attributes) {
        const rendered = attributeText(attribute.name, attribute.value);
        if (rendered !== null) attributes.push(rendered);
      }
      const content = directive.content;
      switch (content.kind) {
        case "none":
          return `::${directive.name}${attributeBlock(attributes)}`;
        case "blocks":
          return blockDirective(directive.name, attributes, blocksText(content.value));
        case "text":
          return blockDirective(directive.name, attributes, content.value);
        case "code-entries":
          return blockDirective(
            directive.name,
            attributes,
            content.value.map((entry) => codeText(entry.code, entry.label)).join("\n\n"),
          );
      }
    }
  }
}

function attributeText(name: string, value: AttributeValue): string | null {
  switch (value.kind) {
    case "string":
      return stringAttribute(name, value.value);
    case "ratio":
      return stringAttribute(name, `${value.value.width}/${value.value.height}`);
    case "boolean":
      return value.value ? name : null;
  }
}

function listText(list: List): string {
  const items: string[] = [];
  list.items.forEach((item, index) => {
    const prefix = list.kind === "unordered" ? "- " : `${index + 1}. `;
    const separator = item.spread ? "\n\n" : "\n";
    const content = item.blocks.map(blockText).join(separator);
    const indent = " ".repeat(prefix.length);
    const [first, ...rest] = content.split("\n");
    let text = `${prefix}${first ?? ""}`;
    for (const line of rest) {
      text += "\n";
      if (line !== "") text += indent + line;
    }
    items.push(text);
  });
  return items.join(list.spread ? "\n\n" : "\n");
}

function inlines(nodes: readonly InlineNode[], table: boolean, softBreaks: boolean): string {
  let text = "";
  nodes.forEach((node, index) => {
    switch (node.kind) {
      case "text":
        text += escapeText(node.value, index === 0, index + 1 === nodes.length, !table, softBreaks);
        break;
      case "emphasis":
        text += `*${inlines(node.value, table, softBreaks)}*`;
        break;
      case "strong":
        text += `**${inlines(node.value, table, softBreaks)}**`;
        break;
      case "code": {
        const value = table ? node.value.replace(/\|/g, "\\|") : node.value;
        if (value.startsWith(" ") && value.endsWith(" ") && [...value].some((ch) => ch !== " ")) {
          text += `\` ${value} \``;
        } else {
          text += `\`${value}\``;
        }
        break;
      }
      case "link": {
        let destination = "";
        for (const character of node.value.href) {
          if ("\\()<>&\"'|".includes(character)) destination += "\\";
          destination += character;
        }
        text += `[${inlines(node.value.content, table, softBreaks)}](${destination})`;
        break;
      }
    }
  });
  return text;
}

function escapeText(
  value: string,
  first: boolean,
  last: boolean,
  blockSyntax: boolean,
  softBreaks: boolean,
): string {
  let result = "";
  const characters: [string, number][] = [];
  for (let index = 0; index < value.length; ) {
    const point = value.codePointAt(index) as number;
    const character = String.fromCodePoint(point);
    characters.push([character, index]);
    index += character.length;
  }
  const count = characters.length;
  let lineStart = 0;
  characters.forEach(([character, position], index) => {
    const nextIsNewline = value.charAt(position + character.length) === "\n";
    const previousIsNewline = position > 0 && value.charAt(position - 1) === "\n";
    if (character === "\n") {
      if (
        !softBreaks ||
        (first && index === 0) ||
        (last && index + 1 === count) ||
        previousIsNewline ||
        nextIsNewline
      ) {
        result += "&#10;";
      } else {
        result += "\n";
      }
      lineStart = position + 1;
    } else if (
      character === " " &&
      ((first && index === 0) ||
        (last && index + 1 === count) ||
        previousIsNewline ||
        nextIsNewline)
    ) {
      result += "&#32;";
    } else if (character === "\t") {
      result += "&#9;";
    } else {
      const prefix = value.slice(lineStart, position);
      const escapeLineStart = first || lineStart !== 0;
      const followedBySpace = value.charAt(position + character.length) === " ";
      const blockMarker =
        blockSyntax &&
        ((escapeLineStart && prefix === "" && (character === "+" || character === "-")) ||
          (character === "=" && lineStart !== 0 && prefix === "") ||
          ((character === "." || (character === ")" && prefix !== "")) &&
            escapeLineStart &&
            [...prefix].every((digit) => isAsciiDigit(digit.charCodeAt(0))) &&
            followedBySpace));
      if (
        "\\`*_[]<>!|~:".includes(character) ||
        (character === "#" && blockSyntax) ||
        blockMarker ||
        (character === "." && value.slice(0, position).endsWith("www"))
      ) {
        result += "\\";
      }
      result += character;
    }
  });
  return result;
}

function rowText(row: TableRow): string {
  return `| ${row.cells.map((cell) => inlines(cell.content, true, false)).join(" | ")} |`;
}

function codeText(code: CodeBlock, label: string | null): string {
  let maximum = 0;
  let run = 0;
  for (let index = 0; index < code.value.length; index += 1) {
    if (code.value.charCodeAt(index) === 96) {
      run += 1;
      maximum = Math.max(maximum, run);
    } else run = 0;
  }
  const fence = "`".repeat(Math.max(maximum + 1, 3));
  const suffix = label === null ? "" : ` ${escapeMetadata(label)}`;
  return code.value === ""
    ? `${fence}${code.language}${suffix}\n${fence}`
    : `${fence}${code.language}${suffix}\n${code.value}\n${fence}`;
}

function escapeMetadata(value: string): string {
  let result = "";
  for (const character of value) {
    if (character === "`") result += "&#96;";
    else if (character === "&") result += "&#38;";
    else if (character === "\\") result += "&#92;";
    else result += character;
  }
  return result;
}

function stringAttribute(name: string, value: string): string {
  return `${name}="${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function attributeBlock(attributes: readonly string[]): string {
  return attributes.length === 0 ? "" : `{${attributes.join(" ")}}`;
}

function blockDirective(name: string, attributes: readonly string[], body: string): string {
  return body === ""
    ? `:::${name}${attributeBlock(attributes)}\n:::`
    : `:::${name}${attributeBlock(attributes)}\n${body}\n:::`;
}
