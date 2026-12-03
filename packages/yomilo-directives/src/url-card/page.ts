import { checkMediaDelivery, type MediaDelivery, parseMediaDelivery } from "../media.ts";
import { field, noValue, record, tagged, text } from "../shape.ts";

export type FetchState<T> =
  | { readonly state: "available"; readonly value: T }
  | { readonly state: "missing" }
  | { readonly state: "failed"; readonly value: { readonly message: string } }
  | { readonly state: "not-requested" };

export interface PageFetch {
  readonly title: FetchState<string>;
  readonly icon: FetchState<MediaDelivery>;
}

function parseFetchState<T>(
  value: unknown,
  path: string,
  parse: (value: unknown, path: string) => T,
): FetchState<T> {
  const { name, fields } = tagged(
    value,
    path,
    "state",
    ["available", "missing", "failed", "not-requested"],
    true,
  );
  if (name === "available") {
    return { state: "available", value: field(fields, "value", path, parse) };
  }
  if (name === "failed") {
    const content = field(fields, "value", path, (inner, innerPath) =>
      record(inner, innerPath, ["message"], true),
    );
    return {
      state: "failed",
      value: { message: field(content, "message", `${path}.value`, text) },
    };
  }
  noValue(fields, path);
  return name === "missing" ? { state: "missing" } : { state: "not-requested" };
}

export function parsePageFetch(value: unknown): PageFetch {
  const path = "page fetch";
  const fields = record(value, path, ["title", "icon"], true);
  return {
    title: field(fields, "title", path, (item, itemPath) => parseFetchState(item, itemPath, text)),
    icon: field(fields, "icon", path, (item, itemPath) =>
      parseFetchState(item, itemPath, parseMediaDelivery),
    ),
  };
}

export function checkPageFetch(fetch: PageFetch): void {
  if (fetch.icon.state === "available") checkMediaDelivery(fetch.icon.value, "image");
}
