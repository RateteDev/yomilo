import type { Literal } from "unist";

declare module "hast" {
  interface Raw extends Literal {
    type: "raw";
  }
  interface ElementContentMap {
    raw: Raw;
  }
  interface RootContentMap {
    raw: Raw;
  }
}
