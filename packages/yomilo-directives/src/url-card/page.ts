import type { FetchState } from "../fetch-state.ts";
import { checkMediaDelivery, type MediaDelivery } from "../media.ts";

export interface PageFetch {
  readonly title: FetchState<string>;
  readonly icon: FetchState<MediaDelivery>;
}

export function checkPageFetch(fetch: PageFetch): void {
  if (fetch.icon.type === "available") checkMediaDelivery(fetch.icon.value, "image");
}
