import { defineDirective } from "@yomilo/core";

export const fold = defineDirective({
  name: "fold",
  content: "markdown",
  attributes: {
    title: { type: "string", required: true },
    open: { type: "boolean" },
  },
  check: ({ attributes }, report) => {
    if (attributes.title.trim() === "") report("title", "Fold title must not be empty");
  },
});
