import { debugString, wellFormed } from "./text.ts";

export type Fields = Readonly<Record<string, unknown>>;

export function fail(path: string, expected: string): never {
  throw new Error(`Invalid ${path}: expected ${expected}`);
}

export function record(
  value: unknown,
  path: string,
  keys: readonly string[],
  denyUnknown: boolean,
): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail(path, "an object");
  }
  const fields = value as Fields;
  if (denyUnknown) {
    for (const key of Object.keys(fields)) {
      if (fields[key] !== undefined && !keys.includes(key)) {
        throw new Error(`Invalid ${path}: unknown field ${debugString(key)}`);
      }
    }
  }
  return fields;
}

export function required(fields: Fields, key: string, path: string): unknown {
  const value = fields[key];
  if (value === undefined || value === null) {
    throw new Error(`Invalid ${path}: missing field ${debugString(key)}`);
  }
  return value;
}

export function text(value: unknown, path: string): string {
  if (typeof value !== "string") return fail(path, "a string");
  if (wellFormed(value) !== value) return fail(path, "a string without lone surrogates");
  return value;
}

export function integer(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    return fail(path, `an integer from ${min} to ${max}`);
  }
  return value;
}

export function nullable<T>(
  fields: Fields,
  key: string,
  path: string,
  parse: (value: unknown, path: string) => T,
): T | null {
  const value = fields[key];
  return value === undefined || value === null ? null : parse(value, `${path}.${key}`);
}

export function field<T>(
  fields: Fields,
  key: string,
  path: string,
  parse: (value: unknown, path: string) => T,
): T {
  return parse(required(fields, key, path), `${path}.${key}`);
}

export function array<T>(
  value: unknown,
  path: string,
  parse: (value: unknown, path: string) => T,
): T[] {
  if (!Array.isArray(value)) return fail(path, "an array");
  return value.map((item, index) => parse(item, `${path}[${index}]`));
}

export function tagged(
  value: unknown,
  path: string,
  tag: "kind" | "state",
  variants: readonly string[],
  denyUnknown: boolean,
): { readonly name: string; readonly fields: Fields } {
  const fields = record(value, path, [tag, "value"], denyUnknown);
  const name = fields[tag];
  if (typeof name !== "string" || !variants.includes(name)) {
    return fail(`${path}.${tag}`, `one of ${variants.map(debugString).join(", ")}`);
  }
  return { name, fields };
}

export function noValue(fields: Fields, path: string): void {
  const value = fields.value;
  if (value !== undefined && value !== null) fail(`${path}.value`, "no value");
}
