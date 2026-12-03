import { defineDirective, type PrepareContext } from "@yomilo/core";
import type { PageFetch } from "@yomilo/wasm";

export interface PageHost {
  page(href: string): PageFetch | Promise<PageFetch>;
}

export const urlCard = defineDirective({
  name: "url-card",
  content: "none",
  attributes: {
    href: { type: "url", required: true },
  },
  prepare: async (
    { attributes },
    { engine, host }: PrepareContext<PageHost>,
  ): Promise<PageFetch> => {
    const page = await host.page(attributes.href);
    engine.checkPageFetch(page);
    return page;
  },
});
