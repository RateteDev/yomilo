import { defineDirective, type PrepareContext } from "@yomilo/core";
import type { MediaDelivery } from "@yomilo/wasm";

export interface VideoHost {
  video(src: string): MediaDelivery | Promise<MediaDelivery>;
}

export interface VideoData {
  readonly delivery: MediaDelivery;
}

export const video = defineDirective({
  name: "video",
  content: "none",
  attributes: {
    src: { type: "reference", required: true },
    ratio: { type: "ratio" },
    caption: { type: "string" },
    loop: { type: "boolean" },
  },
  prepare: async (
    { attributes },
    { engine, host }: PrepareContext<VideoHost>,
  ): Promise<VideoData> => {
    const delivery = await host.video(attributes.src);
    engine.checkMediaDelivery(delivery, "video");
    return { delivery };
  },
});
