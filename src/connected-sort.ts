/**
 * Native drag-and-drop transactions shared by the dashboard view and layout editor.
 * Mounts connected HA sortables, validates a proposed section move against the
 * captured lane order and waits for native rollback before reporting the result.
 * The caller owns the layout and decides how to apply an accepted move.
 */
import { available } from "./native-components";
import { validatedSlot } from "./layout";
import { place } from "./dom";
import type { Lanes, SectionMove } from "./types";

type Sortable = HTMLElement & { disabled: boolean };
// HA carries the section identity on the item and uses a comment for native rollback.
type Item = HTMLElement & { sortableData?: unknown; placeholder?: Comment };

// HA attaches detail to a plain Event; individual fields must be validated at runtime.
interface SortDetail {
  data?: unknown;
  oldIndex?: unknown;
  newIndex?: unknown;
  index?: unknown;
  item?: unknown;
}

/** Caller-owned snapshot of the lane order at drag start; keep it stable until completion. */
export interface SortState {
  lanes: Lanes;
}

export interface SortOptions<S extends SortState> {
  group: string;
  itemSelector: string;
  handleSelector: string;
  /** Capture the current layout and caller context, or return null to reject the drag. */
  snapshot: () => S | null;
  /** Recheck the captured context after native rollback, once the controller is inactive. */
  valid: (state: S) => boolean;
  available?: () => boolean;
  onFailure?: (error: unknown) => void;
  /** Notify the caller once active, even for a rejected drag. */
  onStart?: () => void;
  /**
   * Report completion once, after the controller becomes inactive.
   * A non-null move is accepted; a non-null reason indicates rejection or interruption.
   * A null move with a null reason means no move was proposed.
   * State is null when the initial snapshot was unavailable.
   */
  onEnd: (move: SectionMove | null, state: S | null, reason: string | null) => void;
}

/** Mounted native wrapper and its event subscriptions for one column. */
interface SortableBinding {
  sort: Sortable;
  list: HTMLElement;
  col: number;
  listeners: AbortController;
}

/** An in-flight drag, including rejected drags that still need native rollback. */
interface DragTransaction<S extends SortState> {
  source: SortableBinding;
  state: S | null;
  proposal?: SectionMove;
  reason: string | null;
  listeners: AbortController;
  initialItems: Item[];
  // Capture fallback clone identities before native code can detach or modify them.
  fallbackGhosts: Item[];
  releaseTimer?: ReturnType<typeof setTimeout>;
}

/** Validate section identities and positions received from native events. */
function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Read the section order, ignoring fallback clones and marking unknown identities as invalid. */
function sectionOrder(list: HTMLElement): number[] {
  return Array.from(list.children)
    .filter((node) => !node.classList.contains("sortable-fallback"))
    .map((node) => {
      const value = (node as Item).sortableData;
      return isIndex(value) ? value : -1;
    });
}

function sameOrder(actual: number[], expected: number[]): boolean {
  return actual.length === expected.length && actual.every((value, i) => value === expected[i]);
}

/** Store the configuration section index in HA's sortable item data. */
export function identify(item: HTMLElement, section: number): void {
  Object.assign(item, { sortableData: section });
}

export class ConnectedSort<S extends SortState = SortState> {
  private drag: DragTransaction<S> | null = null;
  private readonly entries = new Map<HTMLElement, SortableBinding>();

  get active(): boolean {
    return this.drag !== null;
  }

  constructor(readonly options: SortOptions<S>) {}

  /** Check native sortable availability through the caller or component registry. */
  private available(): boolean {
    return this.options.available?.() ?? available("ha-sortable");
  }

  /** Report a native wrapper failure through the caller or the console. */
  private reportFailure(error: unknown): void {
    if (this.options.onFailure) this.options.onFailure(error);
    else console.warn("Column Sections: ha-sortable", error);
  }

  /** Reconcile wrappers and enablement while idle; remove them if native support fails. */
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

  /** Reject the active drag but stay active until native rollback or interruption recovery. */
  invalidate(reason = "layout changed during drag"): void {
    if (this.drag) this.drag.reason ??= reason;
  }

  /** Remove wrappers, recover surviving rollback placeholders and report cancellation if active. */
  clear(reason = "interaction interrupted"): void {
    const drag = this.drag;
    if (drag) this.finishInteraction(drag);
    for (const entry of this.entries.values()) this.unmount(entry);
    if (drag) {
      this.restoreInterruptedItems(drag);
      this.options.onEnd(null, drag.state, drag.reason ?? reason);
    }
  }

  /** Wrap a column list in a native sortable and subscribe to its own drag events. */
  private mount(list: HTMLElement, col: number): SortableBinding {
    const parent = list.parentElement;
    if (!parent) throw Error("Sortable list has no parent");
    const sort = document.createElement("ha-sortable") as Sortable;
    const listeners = new AbortController();
    const entry = { sort, list, col, listeners };
    const on = (name: string, callback: (detail: SortDetail | undefined) => void) => {
      sort.addEventListener(
        name,
        (event) => {
          // A section can contain its own native card sortables.
          if (event.composedPath()[0] !== sort) return;
          event.stopPropagation();
          callback((event as Event & { detail?: SortDetail }).detail);
        },
        { signal: listeners.signal },
      );
    };
    on("drag-start", () => this.begin(entry));
    on("item-moved", (detail) => this.stage(entry, detail, "item-moved"));
    on("item-added", (detail) => this.stage(entry, detail, "item-added"));
    // Consume the source removal event; the destination addition describes the move.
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

  /** Release a wrapper's listeners and return its list to the wrapper's position if attached. */
  private unmount({ sort, list, listeners }: SortableBinding): void {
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

  /** Capture and validate the initial layout; become active even for a rejected drag. */
  private begin(entry: SortableBinding): void {
    if (this.drag) return;
    const state = this.options.snapshot();
    const valid =
      !!state &&
      this.available() &&
      !entry.sort.disabled &&
      this.matchesLaneOrder(state.lanes);
    // SortableJS 1.15.7 marks and appends its fallback clone before emitting start.
    // Capture its identity before native cleanup can remove the marker.
    const initialItems: Item[] = [];
    const fallbackGhosts: Item[] = [];
    for (const { list } of this.entries.values()) {
      for (const item of Array.from(list.children) as Item[]) {
        if (item.classList.contains("sortable-fallback")) fallbackGhosts.push(item);
        else initialItems.push(item);
      }
    }
    const drag: DragTransaction<S> = {
      source: entry,
      state,
      reason: valid ? null : "initial section order or save context unavailable",
      listeners: new AbortController(),
      initialItems,
      fallbackGhosts,
    };
    this.drag = drag;
    this.watchRelease(drag);
    this.options.onStart?.();
  }

  /** Check that every captured lane is mounted and has its expected section order. */
  private matchesLaneOrder(lanes: Lanes): boolean {
    return (
      this.entries.size === lanes.length &&
      [...this.entries.values()].every(
        ({ list, col }) => !!lanes[col] && sameOrder(sectionOrder(list), lanes[col]),
      )
    );
  }

  /** Validate a native drop and stage one move, or reject the drag on a mismatch. */
  private stage(
    entry: SortableBinding,
    detail: SortDetail | undefined,
    event: "item-moved" | "item-added",
  ): void {
    const drag = this.drag;
    if (!drag || drag.reason || !drag.state) return;

    // Resolve the section identity and reported slot for the native event.
    const crossColumn = event === "item-added";
    const expectedEvent = entry === drag.source ? "item-moved" : "item-added";
    const lanes = drag.state.lanes;
    const sourceOrder = lanes[drag.source.col];
    const destinationOrder = lanes[entry.col];
    const sectionIndex = crossColumn
      ? detail?.data
      : isIndex(detail?.oldIndex)
        ? sourceOrder[detail.oldIndex]
        : undefined;
    const reportedSlot = crossColumn ? detail?.index : detail?.newIndex;

    // Accept only one proposal, with an identity belonging to the captured source.
    if (
      drag.proposal !== undefined ||
      event !== expectedEvent ||
      !isIndex(sectionIndex) ||
      !sourceOrder.includes(sectionIndex) ||
      !destinationOrder ||
      !isIndex(reportedSlot)
    ) {
      drag.reason = "native drop identity or source order mismatch";
      return;
    }

    // Check the destination item's identity and the remaining source order for cross-column drops.
    if (
      crossColumn &&
      (!(detail?.item instanceof Element) ||
        detail.item.parentElement !== entry.list ||
        (detail.item as Item).sortableData !== sectionIndex ||
        !sameOrder(
          sectionOrder(drag.source.list),
          sourceOrder.filter((i) => i !== sectionIndex),
        ))
    ) {
      drag.reason = "native drop identity or source order mismatch";
      return;
    }

    // Check the destination order and derive the slot from the DOM.
    const expected = destinationOrder.filter((i) => i !== sectionIndex);
    const actualSlot = validatedSlot(sectionOrder(entry.list), expected, sectionIndex);
    // SortableJS computes newIndex before removing its touch fallback ghost.
    const fallbackOffset = entry === drag.source && drag.fallbackGhosts.length > 0;
    if (
      actualSlot === null ||
      (actualSlot !== reportedSlot && !(fallbackOffset && reportedSlot === actualSlot + 1))
    ) {
      drag.reason = "native drop index or destination order mismatch";
      return;
    }
    drag.proposal = { from: sectionIndex, col: entry.col, slot: actualSlot };
  }

  /** After native rollback, become inactive and report a move only if the snapshot is valid. */
  private end(entry: SortableBinding): void {
    const drag = this.drag;
    if (!drag || drag.source !== entry) return;
    // HA restores the dragged element synchronously after emitting drag-end.
    queueMicrotask(() => {
      if (this.drag !== drag) return;
      const state = drag.state;
      if (!state || !this.matchesLaneOrder(state.lanes)) {
        this.clear("native rollback did not restore section order");
        return;
      }
      this.finishInteraction(drag);
      const reason =
        drag.reason ??
        (!this.available() || !this.options.valid(state)
          ? "layout or save context changed during drag"
          : null);
      this.options.onEnd(reason ? null : (drag.proposal ?? null), state, reason);
    });
  }

  /** Watch for interrupted gestures and recover if native completion never arrives. */
  private watchRelease(drag: DragTransaction<S>): void {
    const doc = drag.source.list.ownerDocument;
    const options = { capture: true, signal: drag.listeners.signal };
    const interrupted = () => {
      if (this.drag === drag) this.clear("native drag completion not received");
    };
    const released = () => {
      if (drag.releaseTimer !== undefined) return;
      // Let all native handlers for the release event run before recovering.
      drag.releaseTimer = setTimeout(interrupted, 0);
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
        if (drag.fallbackGhosts.length > 0) {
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

  /** Clear active state and cancel transaction-specific listeners and recovery timer. */
  private finishInteraction(drag: DragTransaction<S>): void {
    drag.listeners.abort();
    clearTimeout(drag.releaseTimer);
    this.drag = null;
  }

  /** Restore surviving source placeholders and remove native drag artefacts. */
  private restoreInterruptedItems(drag: DragTransaction<S>): void {
    // SortableJS destruction can omit HA's normal rollback callback.
    for (const ghost of drag.fallbackGhosts) ghost.remove();
    for (const item of drag.initialItems) {
      if (item.placeholder) {
        if (item.placeholder.parentNode === drag.source.list) item.placeholder.replaceWith(item);
        else item.placeholder.remove();
        delete item.placeholder;
      }
      item.classList.remove("sortable-ghost", "sortable-chosen", "sortable-drag");
      item.removeAttribute("draggable");
      for (const property of ["transform", "transition", "will-change"])
        item.style.removeProperty(property);
    }
  }
}
