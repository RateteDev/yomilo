import { defineDirective, type PrepareContext } from "@yomilo/core";
import { acceptMediaDelivery, type MediaDelivery } from "./media.ts";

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
  prepare: async ({ attributes }, { host }: PrepareContext<VideoHost>): Promise<VideoData> => ({
    delivery: acceptMediaDelivery(await host.video(attributes.src), "video"),
  }),
});
