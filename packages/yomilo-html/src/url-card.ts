import type { Element, ElementContent } from "hast";

export function buildUrlCard(
  url: string,
  page: { title: string | null; favicon: string | null },
): Element {
  const displayUrl = (() => {
    try {
      const parsed = new URL(url);
      return `${parsed.hostname}${parsed.pathname}${parsed.search}${parsed.hash}`.replace(
        /\/$/,
        "",
      );
    } catch {
      return url;
    }
  })();

  const bodyChildren: ElementContent[] = [
    {
      type: "element",
      tagName: "span",
      properties: { className: ["url-card__title"] },
      children: [{ type: "text", value: page.title ?? displayUrl }],
    },
  ];

  bodyChildren.push({
    type: "element",
    tagName: "span",
    properties: { className: ["url-card__url"] },
    children: [{ type: "text", value: displayUrl }],
  });

  return {
    type: "element",
    tagName: "a",
    properties: {
      className: ["url-card"],
      href: url,
      target: "_blank",
      rel: ["noopener", "noreferrer"],
    },
    children: [
      ...(page.favicon
        ? [
            {
              type: "element" as const,
              tagName: "img",
              properties: { className: ["url-card__favicon"], src: page.favicon, alt: "" },
              children: [],
            },
          ]
        : []),
      {
        type: "element",
        tagName: "div",
        properties: { className: ["url-card__body"] },
        children: bodyChildren,
      },
    ],
  };
}
