export type AttributeKind = "string" | "boolean" | "ratio" | "reference" | "url";
export type ContentKind = "none" | "markdown" | "text" | "code-entries";

export interface AttributeSyntax {
  name: string;
  type: AttributeKind;
  required: boolean;
}

export interface DirectiveSyntax {
  name: string;
  content: ContentKind;
  attributes: AttributeSyntax[];
}

export interface Syntax {
  linkSchemes: readonly string[];
  directives: DirectiveSyntax[];
}

const RESERVED_NAMES = ["section", "code-block", "table"];
const DIRECTIVE_NAME = /^[a-z]+(-[a-z]+)*$/;
const ATTRIBUTE_NAME = /^[a-z][a-z0-9-]*$/;
const LINK_SCHEME = /^[a-z][a-z0-9+.-]*$/;
const DANGEROUS_SCHEMES = ["javascript", "data", "vbscript", "blob", "file"];
const ID_PREFIX = /^[A-Za-z][A-Za-z0-9_-]*$/;

export function idPrefixIsValid(prefix: string): boolean {
  return prefix === "" || ID_PREFIX.test(prefix);
}

export function validateSyntax(syntax: Syntax): string | null {
  for (const scheme of syntax.linkSchemes) {
    if (!LINK_SCHEME.test(scheme)) {
      return `Link scheme '${scheme}' must be a lowercase URI scheme without ':'`;
    }
    if (DANGEROUS_SCHEMES.includes(scheme)) return `Link scheme '${scheme}' is never safe`;
  }
  const names = new Set<string>();
  for (const directive of syntax.directives) {
    const name = directive.name;
    if (!DIRECTIVE_NAME.test(name)) {
      return `Directive name '${name}' must be lowercase letters joined by single hyphens`;
    }
    if (names.has(name)) return `Directive '${name}' is declared twice`;
    names.add(name);
    if (RESERVED_NAMES.includes(name)) {
      return `Directive name '${name}' is reserved for reference IDs of Markdown elements`;
    }
    const attributes = new Set<string>();
    for (const attribute of directive.attributes) {
      if (!ATTRIBUTE_NAME.test(attribute.name)) {
        return `Attribute name '${attribute.name}' of directive '${name}' must be lowercase letters, digits and hyphens`;
      }
      if (attributes.has(attribute.name)) {
        return `Attribute '${attribute.name}' of directive '${name}' is declared twice`;
      }
      attributes.add(attribute.name);
      if (attribute.required && attribute.type === "boolean") {
        return `Boolean attribute '${attribute.name}' of directive '${name}' cannot be required`;
      }
    }
  }
  return null;
}
