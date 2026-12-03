import { parse as parseYaml } from "yaml";

export const ARTICLE_STATUSES = ["draft", "published", "archived", "deleted"] as const;

export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const DEFAULT_ARTICLE_STATUS: ArticleStatus = "published";

export interface Frontmatter {
  category?: string;
  description?: string;
  author?: string;
  published?: string;
  updated?: string;
  tags: string[];
  image?: string;
  status: ArticleStatus;
  reviewed?: string;
}

export type ArticleFrontmatterKey = keyof Frontmatter;

export const ARTICLE_FRONTMATTER_KEYS = [
  "category",
  "description",
  "author",
  "published",
  "updated",
  "tags",
  "image",
  "status",
  "reviewed",
] as const satisfies readonly ArticleFrontmatterKey[];

export const HEADER_FRONTMATTER_KEYS = [
  "description",
  "tags",
  "published",
] as const satisfies readonly ArticleFrontmatterKey[];

export const DATE_FRONTMATTER_KEYS = [
  "published",
  "updated",
  "reviewed",
] as const satisfies readonly ArticleFrontmatterKey[];

const STRING_KEYS = [
  "category",
  "description",
  "author",
  "published",
  "updated",
  "image",
  "reviewed",
] as const satisfies readonly ArticleFrontmatterKey[];

export function parseFrontmatter(source: string): { frontmatter: unknown; body: string } {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match?.[1] || match[2] === undefined) {
    return { frontmatter: {}, body: source };
  }
  const frontmatter = parseYaml(match[1]);
  return { frontmatter, body: match[2] };
}

function readString(fm: Record<string, unknown>, key: ArticleFrontmatterKey): string | undefined {
  const value = fm[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`Frontmatter field "${key}" must be a string`);
  }
  return value;
}

function readTags(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== "string")) {
    throw new Error('Frontmatter field "tags" must be an array of strings');
  }
  return value as string[];
}

function readStatus(value: unknown): ArticleStatus {
  if (value === undefined || value === null) {
    return DEFAULT_ARTICLE_STATUS;
  }
  if (typeof value !== "string" || !(ARTICLE_STATUSES as readonly string[]).includes(value)) {
    throw new Error(
      `Frontmatter field "status" must be one of ${ARTICLE_STATUSES.join(", ")}, got ${JSON.stringify(value)}`,
    );
  }
  return value as ArticleStatus;
}

export function validateFrontmatter(raw: unknown): Frontmatter | null {
  if (typeof raw !== "object" || raw === null || Object.keys(raw).length === 0) {
    return null;
  }
  const fm = raw as Record<string, unknown>;

  const frontmatter: Frontmatter = {
    tags: readTags(fm.tags),
    status: readStatus(fm.status),
  };
  for (const key of STRING_KEYS) {
    const value = readString(fm, key);
    if (value !== undefined) {
      frontmatter[key] = value;
    }
  }
  return frontmatter;
}
