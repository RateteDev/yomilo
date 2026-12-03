import type { Element, ElementContent, Root, RootContent } from "hast";

type CollapseState = "closed" | "open";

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

function takeCollapseState(heading: Element): CollapseState | null {
  const state = heading.properties?.dataCollapse;
  if (state !== "closed" && state !== "open") {
    return null;
  }
  delete heading.properties.dataCollapse;
  return state;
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
  const collapsible = new Map<Element, CollapseState>();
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
      const state = takeCollapseState(child);
      if (subsectionId !== null) {
        currentSubsection = section(subsectionId, child);
        current.children.push(currentSubsection);
        if (state !== null) {
          collapsible.set(currentSubsection, state);
        }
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
  for (const [subsection, state] of collapsible) {
    subsection.properties = { ...subsection.properties, dataFold: state };
  }
  return result;
}

export function rehypeArticleStructure() {
  return (tree: Root | Element): void => {
    tree.children = wrapSections(tree.children) as typeof tree.children;
  };
}
