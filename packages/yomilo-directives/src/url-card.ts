import { defineDirective, type PrepareContext } from "@yomilo/core";
import { checkPageFetch, type PageFetch } from "./url-card/page.ts";

export type { FetchState } from "./fetch-state.ts";
export type { PageFetch } from "./url-card/page.ts";

export interface PageHost {
  page(href: string): PageFetch | Promise<PageFetch>;
}

export const urlCard = defineDirective({
  name: "url-card",
  content: "none",
  attributes: {
    href: { type: "url", required: true },
  },
  prepare: async ({ attributes }, { host }: PrepareContext<PageHost>): Promise<PageFetch> => {
    const page = await host.page(attributes.href);
    checkPageFetch(page);
    return page;
  },
});
