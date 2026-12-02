export function requiredElement<T extends Element>(parent: ParentNode, selector: string): T {
  const element = parent.querySelector<T>(selector);
  if (!element) throw new Error("Missing template element: " + selector);
  return element;
}

export function iconElement(icon: string): HTMLElement {
  return Object.assign(document.createElement("ha-icon"), { icon });
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
