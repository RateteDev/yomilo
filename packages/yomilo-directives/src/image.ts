import { defineDirective, type PrepareContext } from "@yomilo/core";
import { acceptMediaDelivery, type MediaDelivery } from "./media.ts";

export interface ImageHost {
  image(src: string): MediaDelivery | Promise<MediaDelivery>;
}

export interface ImageData {
  readonly delivery: MediaDelivery;
}

export const image = defineDirective({
  name: "image",
  content: "none",
  attributes: {
    src: { type: "reference", required: true },
    alt: { type: "string" },
    ratio: { type: "ratio" },
    caption: { type: "string" },
    zoom: { type: "boolean" },
  },
  prepare: async ({ attributes }, { host }: PrepareContext<ImageHost>): Promise<ImageData> => ({
    delivery: acceptMediaDelivery(await host.image(attributes.src), "image"),
  }),
});
