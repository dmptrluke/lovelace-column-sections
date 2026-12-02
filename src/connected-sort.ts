import { available } from "./native-components";
import { sectionIndex, validatedSlot } from "./layout";
import type { Lanes, SectionMove } from "./types";

export type Sortable = HTMLElement & { disabled?: boolean };
interface SortDetail {
  data?: unknown;
  oldIndex?: unknown;
  item?: unknown;
}
export interface SortState {
  lanes: Lanes;
}
export interface SortOptions<S extends SortState> {
  group: string;
  itemSelector: string;
  handleSelector: string;
  snapshot: () => S | null;
  readItem: (node: Element) => number | null;
  valid: (state: S) => boolean;
  available?: () => boolean;
  onFailure?: (error: unknown) => void;
  onStart?: () => void;
  onEnd?: (move: SectionMove | null, state: S | null, invalid: boolean) => void;
}
interface Entry {
  sort: Sortable;
  list: HTMLElement;
  col: number;
  configured: boolean;
  listeners: [string, EventListener][];
}
interface Drag<S extends SortState> {
  source: Entry;
  state: S;
  original: number[];
  invalid: boolean;
  pending: SectionMove | null;
}

export class ConnectedSort<S extends SortState = SortState> {
  active: Drag<S> | null = null;
  readonly lists = new Map<Sortable, Entry>();

  constructor(readonly options: SortOptions<S>) {}

  private available(): boolean {
    return this.options.available?.() ?? available("ha-sortable");
  }

  private reportFailure(error: unknown): void {
    if (this.options.onFailure) this.options.onFailure(error);
    else console.warn("Column Sections: ha-sortable", error);
  }

  attach(list: HTMLElement, col: number, mount?: (sort: Sortable) => void): Sortable {
    const sort: Sortable = document.createElement("ha-sortable");
    sort.setAttribute("disabled", "");
    const entry: Entry = { sort, list, col, configured: false, listeners: [] };
    this.lists.set(sort, entry);

    const on = (name: string, fn: (detail: SortDetail | undefined) => void) => {
      const handler: EventListener = (event) => {
        if (event.composedPath()[0] !== sort) return;
        event.stopPropagation();
        fn(event instanceof CustomEvent ? event.detail : undefined);
      };
      sort.addEventListener(name, handler);
      entry.listeners.push([name, handler]);
    };
    on("drag-start", () => this.begin(entry));
    on("item-moved", (detail) => this.stage(entry, detail, false));
    on("item-added", (detail) => this.stage(entry, detail, true));
    on("item-removed", () => {});
    on("drag-end", () => this.end(entry));

    try {
      if (mount) mount(sort);
      else sort.append(list);
      return sort;
    } catch (error) {
      this.detach(sort);
      sort.remove();
      throw error;
    }
  }

  enable(sort: Sortable, enabled: boolean): boolean {
    const entry = this.lists.get(sort);
    if (!entry) return false;
    if (!this.available()) {
      sort.setAttribute("disabled", "");
      if (entry.configured) {
        try {
          sort.disabled = true;
        } catch {}
      }
      return false;
    }
    try {
      if (!entry.configured) {
        Object.assign(sort, {
          group: this.options.group,
          draggableSelector: this.options.itemSelector,
          handleSelector: this.options.handleSelector,
          rollback: true,
          options: { direction: "vertical", emptyInsertThreshold: 24, animation: 150 },
        });
        entry.configured = true;
      }
      sort.disabled = !enabled;
      return enabled;
    } catch (error) {
      this.reportFailure(error);
      sort.setAttribute("disabled", "");
      try {
        sort.disabled = true;
      } catch {}
      return false;
    }
  }

  detach(sort: Sortable): void {
    const entry = this.lists.get(sort);
    if (!entry) return;
    if (this.active?.source === entry) this.cancel();
    for (const [name, handler] of entry.listeners) sort.removeEventListener(name, handler);
    if (entry.configured) {
      try {
        sort.disabled = true;
      } catch (error) {
        this.reportFailure(error);
      }
    }
    this.lists.delete(sort);
  }

  clear(): void {
    this.cancel();
    for (const sort of [...this.lists.keys()]) this.detach(sort);
  }

  cancel(): void {
    if (!this.active) return;
    this.active = null;
    this.options.onEnd?.(null, null, false);
  }

  invalidate(): void {
    if (this.active) this.active.invalid = true;
  }

  private begin(entry: Entry): void {
    if (this.active || !this.available() || entry.sort.disabled) return;
    const state = this.options.snapshot();
    if (!state || !Array.isArray(state.lanes[entry.col])) return;
    this.active = {
      source: entry,
      state,
      original: state.lanes[entry.col].slice(),
      invalid: false,
      pending: null,
    };
    this.options.onStart?.();
  }

  private stage(entry: Entry, detail: SortDetail | undefined, added: boolean): void {
    const drag = this.active;
    if (!drag || drag.invalid) return;
    if ((added && drag.source === entry) || (!added && drag.source !== entry)) {
      drag.invalid = true;
      return;
    }

    const oldIndex = sectionIndex(detail?.oldIndex);
    const from = added
      ? sectionIndex(detail?.data)
      : oldIndex === null
        ? undefined
        : drag.original[oldIndex];
    if (typeof from !== "number" || !drag.original.includes(from) || !drag.state.lanes[entry.col]) {
      drag.invalid = true;
      return;
    }
    if (
      added &&
      (!(detail?.item instanceof Element) || this.options.readItem(detail.item) !== from)
    ) {
      drag.invalid = true;
      return;
    }
    const order = [...entry.list.children]
      .map((node) => this.options.readItem(node))
      .filter((index): index is number => index !== null && Number.isInteger(index));
    const expected = drag.state.lanes[entry.col].filter((index) => index !== from);
    const slot = validatedSlot(order, expected, from);
    if (slot === null) {
      drag.invalid = true;
      return;
    }
    drag.pending = { from, col: entry.col, slot };
  }

  private end(entry: Entry): void {
    const drag = this.active;
    if (!drag || drag.source !== entry) return;
    // Collect the final sortable events before committing the move.
    queueMicrotask(() => {
      if (this.active !== drag) return;
      this.active = null;
      const valid = !drag.invalid && this.options.valid(drag.state);
      this.options.onEnd?.(valid ? drag.pending : null, drag.state, !valid);
    });
  }
}
