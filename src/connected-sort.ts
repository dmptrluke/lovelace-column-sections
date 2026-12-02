import { available } from "./native-components";
import { validatedSlot } from "./layout";
import { place } from "./dom";
import type { Lanes, SectionMove } from "./types";

type Sortable = HTMLElement & { disabled: boolean };
type Item = HTMLElement & { sortableData?: unknown; placeholder?: Comment };
interface SortDetail {
  data?: unknown;
  oldIndex?: unknown;
  newIndex?: unknown;
  index?: unknown;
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
  valid: (state: S) => boolean;
  available?: () => boolean;
  onFailure?: (error: unknown) => void;
  onStart?: () => void;
  onEnd: (move: SectionMove | null, state: S | null, reason: string | null) => void;
}
interface Entry {
  sort: Sortable;
  list: HTMLElement;
  col: number;
  listeners: AbortController;
}
interface Drag<S extends SortState> {
  source: Entry;
  state: S | null;
  proposal?: SectionMove;
  reason: string | null;
  listeners: AbortController;
  items: Item[];
  release?: ReturnType<typeof setTimeout>;
}
function index(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function order(list: HTMLElement): number[] {
  return Array.from(list.children)
    .filter((node) => !node.classList.contains("sortable-fallback"))
    .map((node) => {
      const value = (node as Item).sortableData;
      return index(value) ? value : -1;
    });
}
function matches(actual: number[], expected: number[]): boolean {
  return actual.length === expected.length && actual.every((value, i) => value === expected[i]);
}
export function identify(item: HTMLElement, section: number): void {
  Object.assign(item, { sortableData: section });
}

export class ConnectedSort<S extends SortState = SortState> {
  private drag: Drag<S> | null = null;
  private readonly entries = new Map<HTMLElement, Entry>();
  get active(): boolean {
    return this.drag !== null;
  }

  constructor(readonly options: SortOptions<S>) {}

  private available(): boolean {
    return this.options.available?.() ?? available("ha-sortable");
  }
  private reportFailure(error: unknown): void {
    if (this.options.onFailure) this.options.onFailure(error);
    else console.warn("Column Sections: ha-sortable", error);
  }

  sync(lists: HTMLElement[], enabled: boolean): void {
    if (this.drag) return;
    if (!this.available()) {
      this.clear();
      return;
    }
    try {
      for (const entry of this.entries.values()) {
        if (lists[entry.col] !== entry.list) this.unmount(entry);
      }
      for (const [col, list] of lists.entries()) {
        const entry = this.entries.get(list) ?? this.mount(list, col);
        entry.sort.disabled = !enabled;
      }
    } catch (error) {
      this.reportFailure(error);
      this.clear();
    }
  }

  private mount(list: HTMLElement, col: number): Entry {
    const parent = list.parentElement;
    if (!parent) throw Error("Sortable list has no parent");
    const sort = document.createElement("ha-sortable") as Sortable;
    const listeners = new AbortController();
    const entry = { sort, list, col, listeners };
    const on = (name: string, callback: (detail: SortDetail | undefined) => void) => {
      sort.addEventListener(
        name,
        (event) => {
          if (event.composedPath()[0] !== sort) return;
          event.stopPropagation();
          callback(event instanceof CustomEvent ? event.detail : undefined);
        },
        { signal: listeners.signal },
      );
    };
    on("drag-start", () => this.begin(entry));
    on("item-moved", (detail) => this.stage(entry, detail, false));
    on("item-added", (detail) => this.stage(entry, detail, true));
    on("item-removed", () => {});
    on("drag-end", () => this.end(entry));
    this.entries.set(list, entry);
    Object.assign(sort, {
      disabled: true,
      group: this.options.group,
      draggableSelector: this.options.itemSelector,
      handleSelector: this.options.handleSelector,
      rollback: true,
      options: { direction: "vertical", emptyInsertThreshold: 24, animation: 150 },
    });
    parent.insertBefore(sort, list);
    place(sort, list, 0);
    return entry;
  }

  private unmount({ sort, list, listeners }: Entry): void {
    listeners.abort();
    try {
      sort.disabled = true;
    } catch (error) {
      this.reportFailure(error);
    }
    if (list.parentElement === sort) {
      const parent = sort.parentElement;
      if (parent) place(parent, list, Array.from(parent.children).indexOf(sort));
      else list.remove();
    }
    sort.remove();
    this.entries.delete(list);
  }

  // Invalidation preserves the interaction until native rollback completes.
  invalidate(reason = "layout changed during drag"): void {
    if (this.drag) this.drag.reason ??= reason;
  }

  clear(reason = "interaction interrupted"): void {
    const drag = this.drag;
    if (drag) this.finishInteraction(drag);
    for (const entry of this.entries.values()) this.unmount(entry);
    if (drag) {
      this.restoreInterruptedItems(drag.source.list, drag.items);
      this.options.onEnd(null, drag.state, drag.reason ?? reason);
    }
  }

  private finishInteraction(drag: Drag<S>): void {
    drag.listeners.abort();
    clearTimeout(drag.release);
    this.drag = null;
  }

  private restoreInterruptedItems(source: HTMLElement, items: Item[]): void {
    // SortableJS destruction can omit HA's normal rollback callback.
    for (const item of items) {
      if (item.classList.contains("sortable-fallback")) {
        item.remove();
        continue;
      }
      if (item.placeholder) {
        if (item.placeholder.parentNode === source) item.placeholder.replaceWith(item);
        else item.placeholder.remove();
        delete item.placeholder;
      }
      item.classList.remove("sortable-ghost", "sortable-chosen", "sortable-drag");
      item.removeAttribute("draggable");
      for (const property of ["transform", "transition", "will-change"])
        item.style.removeProperty(property);
    }
  }

  private begin(entry: Entry): void {
    if (this.drag) return;
    const state = this.options.snapshot();
    const valid =
      !!state &&
      this.available() &&
      !entry.sort.disabled &&
      this.entries.size === state.lanes.length &&
      [...this.entries.values()].every(
        ({ list, col }) => !!state.lanes[col] && matches(order(list), state.lanes[col]),
      );
    const drag: Drag<S> = {
      source: entry,
      state,
      reason: valid ? null : "initial section order or save context unavailable",
      listeners: new AbortController(),
      items: [...this.entries.values()].flatMap(({ list }) => Array.from(list.children) as Item[]),
    };
    this.drag = drag;
    this.watchRelease(drag);
    this.options.onStart?.();
  }

  private watchRelease(drag: Drag<S>): void {
    const doc = drag.source.list.ownerDocument;
    const options = { capture: true, signal: drag.listeners.signal };
    const interrupted = () => {
      if (this.drag === drag) this.clear("native drag completion not received");
    };
    const released = () => {
      if (drag.release !== undefined) return;
      // Let all native handlers for the release event run before recovering.
      drag.release = setTimeout(interrupted, 0);
    };
    for (const event of ["pointerup", "mouseup", "touchend", "dragend", "drop"])
      doc.addEventListener(event, released, options);
    doc.addEventListener(
      "touchcancel",
      () => {
        this.invalidate("touch gesture cancelled");
        released();
      },
      options,
    );
    doc.addEventListener(
      "pointercancel",
      () => {
        // Native HTML dragging itself emits pointercancel; fallback dragging has a ghost.
        if (drag.items.some((item) => item.classList.contains("sortable-fallback"))) {
          this.invalidate("pointer gesture cancelled");
          released();
        }
      },
      options,
    );
    doc.defaultView?.addEventListener(
      "blur",
      () => {
        if (this.drag === drag) this.clear("window lost focus");
      },
      { signal: drag.listeners.signal },
    );
    doc.addEventListener(
      "visibilitychange",
      () => {
        if (doc.hidden && this.drag === drag) this.clear("document hidden");
      },
      options,
    );
  }

  private stage(entry: Entry, detail: SortDetail | undefined, added: boolean): void {
    const drag = this.drag;
    if (!drag || drag.reason || !drag.state) return;
    const lanes = drag.state.lanes;
    const source = lanes[drag.source.col];
    const destination = lanes[entry.col];
    const from = added
      ? detail?.data
      : index(detail?.oldIndex)
        ? source[detail.oldIndex]
        : undefined;
    const slot = added ? detail?.index : detail?.newIndex;
    if (
      drag.proposal !== undefined ||
      added === (entry === drag.source) ||
      !index(from) ||
      !source.includes(from) ||
      !destination ||
      !index(slot) ||
      (added &&
        (!(detail?.item instanceof Element) ||
          detail.item.parentElement !== entry.list ||
          (detail.item as Item).sortableData !== from ||
          !matches(
            order(drag.source.list),
            source.filter((i) => i !== from),
          )))
    ) {
      drag.reason = "native drop identity or source order mismatch";
      return;
    }
    const expected = destination.filter((i) => i !== from);
    const actualSlot = validatedSlot(order(entry.list), expected, from);
    // SortableJS computes newIndex before removing its touch fallback ghost.
    const fallbackOffset =
      entry === drag.source &&
      drag.items.some((item) => item.classList.contains("sortable-fallback"));
    if (
      actualSlot === null ||
      (actualSlot !== slot && !(fallbackOffset && slot === actualSlot + 1))
    ) {
      drag.reason = "native drop index or destination order mismatch";
      return;
    }
    drag.proposal = { from, col: entry.col, slot: actualSlot };
  }

  private end(entry: Entry): void {
    const drag = this.drag;
    if (!drag || drag.source !== entry) return;
    // HA restores the dragged element synchronously after emitting drag-end.
    queueMicrotask(() => {
      if (this.drag !== drag) return;
      const rolledBack =
        !!drag.state &&
        [...this.entries.values()].every(({ list, col }) =>
          matches(order(list), drag.state!.lanes[col]),
        );
      if (!rolledBack) {
        this.clear("native rollback did not restore section order");
        return;
      }
      this.finishInteraction(drag);
      const reason =
        drag.reason ??
        (!this.available() || !this.options.valid(drag.state!)
          ? "layout or save context changed during drag"
          : null);
      this.options.onEnd(reason ? null : (drag.proposal ?? null), drag.state, reason);
    });
  }
}
