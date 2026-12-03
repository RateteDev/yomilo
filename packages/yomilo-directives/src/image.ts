import { defineDirective, type PrepareContext } from "@yomilo/core";
import type { MediaDelivery } from "@yomilo/wasm";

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
  prepare: async (
    { attributes },
    { engine, host }: PrepareContext<ImageHost>,
  ): Promise<ImageData> => {
    const delivery = await host.image(attributes.src);
    engine.checkMediaDelivery(delivery, "image");
    return { delivery };
  },
});
