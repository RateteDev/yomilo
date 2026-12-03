import { defineDirective } from "@yomilo/core";

const TYPES = ["note", "warning", "caution"];

export const callout = defineDirective({
  name: "callout",
  content: "markdown",
  attributes: {
    type: { type: "string" },
    label: { type: "string" },
  },
  check: ({ attributes }, report) => {
    const type = attributes.type;
    if (type === undefined || TYPES.includes(type)) return;
    const written = type.trim().toLowerCase();
    const candidates =
      written === "" ? [] : TYPES.filter((candidate) => candidate.startsWith(written));
    report(
      "type",
      "Callout type must be note, warning, or caution",
      candidates.length === 1 ? { value: candidates[0] as string } : undefined,
    );
  },
});
