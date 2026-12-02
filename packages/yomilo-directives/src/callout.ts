import { defineDirective } from "@yomilo/core";

const TYPES = new Set(["note", "warning", "caution"]);

export const callout = defineDirective({
  name: "callout",
  content: "markdown",
  id: "callout",
  attributes: {
    type: { type: "string" },
    label: { type: "string" },
  },
  check: ({ attributes }, report) => {
    if (attributes.type !== undefined && !TYPES.has(attributes.type)) {
      report("type", "Callout type must be note, warning, or caution");
    }
  },
});
