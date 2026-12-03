import { checkMediaDelivery, type MediaDelivery } from "../media.ts";

export type FetchState<T> =
  | { readonly state: "available"; readonly value: T }
  | { readonly state: "missing" }
  | { readonly state: "failed"; readonly value: { readonly message: string } }
  | { readonly state: "not-requested" };

export interface PageFetch {
  readonly title: FetchState<string>;
  readonly icon: FetchState<MediaDelivery>;
}

export function checkPageFetch(fetch: PageFetch): void {
  if (fetch.icon.state === "available") checkMediaDelivery(fetch.icon.value, "image");
}
