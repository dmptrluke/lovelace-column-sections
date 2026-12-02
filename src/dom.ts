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

export function place(parent: HTMLElement, node: HTMLElement, i: number) {
  const before = parent.children[i] || null;
  if (before === node) return;
  const movable = parent as HTMLElement & {
    moveBefore?: (node: Node, before: Node | null) => void;
  };
  if (movable.moveBefore && parent.isConnected && node.isConnected) {
    try {
      movable.moveBefore(node, before);
      return;
    } catch {}
  }
  parent.insertBefore(node, before);
}
