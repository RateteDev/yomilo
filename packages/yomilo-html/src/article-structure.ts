import type { Element, ElementContent, Root, RootContent } from "hast";

function isElement(node: RootContent | ElementContent | undefined): node is Element {
  return node?.type === "element";
}

function sectionHeadingOf(node: RootContent | ElementContent): Element | null {
  return isElement(node) && node.tagName === "h2" ? node : null;
}

function takeId(heading: Element): string | null {
  const id = heading.properties?.id;
  if (typeof id !== "string" || id === "") {
    return null;
  }
  delete heading.properties.id;
  return id;
}

function section(id: string, first: RootContent | ElementContent): Element {
  return {
    type: "element",
    tagName: "section",
    properties: { id },
    children: [first as ElementContent],
  };
}

function wrapSections(
  children: (RootContent | ElementContent)[],
): (RootContent | ElementContent)[] {
  const result: (RootContent | ElementContent)[] = [];
  let current: Element | null = null;
  let currentSubsection: Element | null = null;

  for (const child of children) {
    const sectionHeading = sectionHeadingOf(child);
    const sectionId = sectionHeading ? takeId(sectionHeading) : null;
    if (sectionId !== null) {
      current = section(sectionId, child);
      currentSubsection = null;
      result.push(current);
      continue;
    }

    if (current !== null && isElement(child) && child.tagName === "h3") {
      const subsectionId = takeId(child);
      if (subsectionId !== null) {
        currentSubsection = section(subsectionId, child);
        current.children.push(currentSubsection);
        continue;
      }
    }

    const container = currentSubsection ?? current;
    if (container === null) {
      result.push(child);
    } else {
      container.children.push(child as ElementContent);
    }
  }
  return result;
}

export function rehypeArticleStructure() {
  return (tree: Root | Element): void => {
    tree.children = wrapSections(tree.children) as typeof tree.children;
  };
}
