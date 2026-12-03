// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
import { nativeEvent } from "./native-event";
import { ConnectedSort, identify } from "../src/connected-sort";

class FakeSortable extends HTMLElement {
  disabled = true;
  group = "";
  draggableSelector = "";
  handleSelector = "";
  rollback = false;
  options = {};
}
beforeAll(() => customElements.define("ha-sortable", FakeSortable));
const controllers: ConnectedSort[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) controller.clear();
  document.body.replaceChildren();
  vi.useRealTimers();
});

function setup() {
  let valid = true,
    available = true;
  const state = { lanes: [[0, 1], [2], []] };
  const onStart = vi.fn(),
    onEnd = vi.fn();
  const sort = new ConnectedSort({
    group: "test",
    itemSelector: ".section",
    handleSelector: ".handle",
    snapshot: () => state,
    valid: () => valid,
    available: () => available,
    onStart,
    onEnd,
  });
  controllers.push(sort);
  const lists = state.lanes.map((lane) => {
    const list = document.createElement("div");
    for (const index of lane) {
      const item = document.createElement("div");
      item.className = "section";
      identify(item, index);
      list.append(item);
    }
    document.body.append(list);
    return list;
  });
  sort.sync(lists, true);
  const elements = lists.map((list) => list.parentElement as FakeSortable);
  const event = (col: number, name: string, detail?: object) =>
    elements[col].dispatchEvent(nativeEvent(name, detail));
  let item: Element, placeholder: Comment;
  const start = (index = 0) => {
    item = lists[0].children[index];
    placeholder = document.createComment("sort-placeholder");
    item.after(placeholder);
    Object.assign(item, { placeholder });
    item.classList.add("sortable-ghost", "sortable-chosen");
    event(0, "drag-start");
  };
  const finish = async () => {
    event(0, "drag-end");
    placeholder?.replaceWith(item);
    Reflect.deleteProperty(item, "placeholder");
    item.classList.remove("sortable-ghost", "sortable-chosen");
    await Promise.resolve();
  };
  const drop = (col: number, slot: number, from = 0) => {
    start(from);
    const siblings = [...lists[col].children].filter((node) => node !== item);
    lists[col].insertBefore(item, siblings[slot] ?? null);
    if (col === 0) event(0, "item-moved", { oldIndex: from, newIndex: slot });
    else {
      event(col, "item-added", { index: slot, data: from, item });
      event(0, "item-removed", { index: from });
    }
  };
  return {
    sort,
    lists,
    elements,
    event,
    start,
    finish,
    drop,
    onStart,
    onEnd,
    state,
    stale: () => {
      valid = false;
    },
    unavailable: () => {
      available = false;
    },
  };
}
it("mounts once and enables native rollback", () => {
  const x = setup();
  expect(x.elements.every((el) => el.rollback && !el.disabled)).toBe(true);
  x.sort.sync(x.lists, true);
  expect(x.lists.map((l) => l.parentElement)).toEqual(x.elements);
  x.start();
  x.event(0, "drag-start");
  expect(x.onStart).toHaveBeenCalledTimes(1);
});
it.each([
  [0, 1],
  [1, 1],
  [2, 0],
])("commits one move to column %i slot %i after rollback", async (col, slot) => {
  const x = setup();
  const original = x.lists.map((l) => [...l.children]);
  x.drop(col, slot);
  x.onEnd.mockImplementation(() => {
    expect(x.sort.active).toBe(false);
    expect(x.lists.map((l) => [...l.children])).toEqual(original);
  });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col, slot }, x.state, null);
  expect(x.sort.active).toBe(false);
});
it("does not commit a drag without movement", async () => {
  const x = setup();
  x.start();
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, null);
});
it("invalidates without releasing the render lock", async () => {
  const x = setup();
  x.drop(1, 1);
  x.sort.invalidate();
  expect(x.sort.active).toBe(true);
  x.sort.sync(x.lists.slice(0, 1), false);
  expect(x.lists.map((l) => l.parentElement)).toEqual(x.elements);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("rejects a stale snapshot", async () => {
  const x = setup();
  x.drop(0, 1);
  x.stale();
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("rejects incorrect native destination index", async () => {
  const x = setup();
  x.start();
  x.lists[0].append(x.lists[0].children[0]);
  x.event(0, "item-moved", { oldIndex: 0, newIndex: 0 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("rejects multiple drop proposals", async () => {
  const x = setup();
  x.drop(0, 1);
  x.event(0, "item-moved", { oldIndex: 0, newIndex: 1 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("ignores nested events", () => {
  const x = setup();
  x.lists[0].dispatchEvent(new CustomEvent("drag-start", { bubbles: true, composed: true }));
  expect(x.onStart).not.toHaveBeenCalled();
});
it("clears wrappers and listeners when the view is torn down", () => {
  const x = setup();
  const original = x.lists.map((list) => [...list.children]);
  x.drop(1, 1);
  x.sort.clear();
  expect(x.sort.active).toBe(false);
  expect(x.lists.every((l) => l.parentElement === document.body)).toBe(true);
  expect(x.elements.every((el) => el.disabled && !el.isConnected)).toBe(true);
  expect(x.lists.map((list) => [...list.children])).toEqual(original);
  expect(x.lists[0].children[0].className).toBe("section");
  expect(x.lists[0].childNodes.length).toBe(2);
  x.event(0, "drag-start");
  expect(x.onStart).toHaveBeenCalledTimes(1);
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("restores normal lists when native capability disappears", () => {
  const x = setup();
  x.unavailable();
  x.sort.sync(x.lists, true);
  expect(x.lists.every((l) => l.parentElement === document.body)).toBe(true);
});
it.each([null, "", false, "0", NaN, -1, 1.5])("rejects invalid item identity %s", async (data) => {
  const x = setup();
  x.start();
  const item = x.lists[0].children[0];
  x.lists[1].append(item);
  x.event(1, "item-added", { data, item, index: 1 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("rejects an item reference that is not in the destination", async () => {
  const x = setup();
  x.start();
  x.event(1, "item-added", { data: 0, item: x.lists[0].children[0], index: 1 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("preserves hidden section indices", async () => {
  const x = setup();
  (x.lists[0].children[0] as HTMLElement).hidden = true;
  x.drop(1, 0, 1);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 1, col: 1, slot: 0 }, x.state, null);
});
it("rejects a failed native rollback", async () => {
  const x = setup();
  x.drop(1, 1);
  x.event(0, "drag-end");
  await Promise.resolve();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("removes obsolete wrappers and retains existing lists", () => {
  const x = setup();
  x.sort.sync(x.lists.slice(0, 2), true);
  expect(x.elements[2].isConnected).toBe(false);
  expect(x.lists[2].parentElement).toBe(document.body);
  expect(x.lists[0].parentElement).toBe(x.elements[0]);
});

it("accepts the native fallback ghost during drag-start", async () => {
  const x = setup();
  const ghost = x.lists[0].children[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  ghost.remove();
  const item = x.lists[0].children[0];
  x.lists[1].append(item);
  x.event(1, "item-added", { index: 1, data: 0, item });
  x.event(0, "item-removed", { index: 0 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col: 1, slot: 1 }, x.state, null);
});
it("holds the render lock even when the initial list fails validation", async () => {
  const x = setup();
  const unknown = document.createElement("div");
  x.lists[0].append(unknown);
  x.start();
  expect(x.sort.active).toBe(true);
  unknown.remove();
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});

it.each(["pointerup", "mouseup", "touchend", "dragend", "drop"])(
  "recovers a missing native completion after %s",
  async (event) => {
    vi.useFakeTimers();
    const x = setup();
    const original = x.lists.map((list) => [...list.children]);
    x.drop(1, 1);
    document.dispatchEvent(new Event(event, { bubbles: true }));
    expect(x.sort.active).toBe(true);
    await vi.runAllTimersAsync();
    expect(x.sort.active).toBe(false);
    expect(x.lists.map((list) => [...list.children])).toEqual(original);
    expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
  },
);
it("allows the ordinary native completion before release recovery", async () => {
  vi.useFakeTimers();
  const x = setup();
  x.drop(1, 1);
  document.dispatchEvent(new Event("pointerup", { bubbles: true }));
  await x.finish();
  await vi.runAllTimersAsync();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col: 1, slot: 1 }, x.state, null);
  expect(x.elements.every((el) => el.isConnected)).toBe(true);
});
it("recovers on window blur without native rollback", () => {
  const x = setup();
  const item = x.lists[0].children[0] as HTMLElement;
  x.drop(1, 1);
  item.style.willChange = "all";
  item.style.transform = "translate3d(1px,0,0)";
  item.style.transition = "transform 150ms";
  item.draggable = true;
  window.dispatchEvent(new Event("blur"));
  expect(x.sort.active).toBe(false);
  expect(item.parentElement).toBe(x.lists[0]);
  expect(item.hasAttribute("draggable")).toBe(false);
  expect(item.className).toBe("section");
  expect(item.style.cssText).toBe("");
  expect(Reflect.has(item, "placeholder")).toBe(false);
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("does not treat native pointercancel at drag start as a release", async () => {
  vi.useFakeTimers();
  const x = setup();
  x.start();
  document.dispatchEvent(new Event("pointercancel", { bubbles: true }));
  await vi.runAllTimersAsync();
  expect(x.sort.active).toBe(true);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, null);
});
it("cancels a touch fallback on pointercancel", async () => {
  vi.useFakeTimers();
  const x = setup();
  const ghost = x.lists[0].children[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  document.dispatchEvent(new Event("pointercancel", { bubbles: true }));
  await vi.runAllTimersAsync();
  expect(x.sort.active).toBe(false);
  expect(ghost.isConnected).toBe(false);
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});
it("rejects a native completion following touchcancel", async () => {
  vi.useFakeTimers();
  const x = setup();
  x.drop(1, 1);
  document.dispatchEvent(new Event("touchcancel", { bubbles: true }));
  await x.finish();
  await vi.runAllTimersAsync();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});

it("ignores element focus loss during a drag", async () => {
  const x = setup();
  x.start();
  x.lists[0].dispatchEvent(new FocusEvent("blur", { composed: true }));
  expect(x.sort.active).toBe(true);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, null);
});
it("recovers when the document becomes hidden", () => {
  const x = setup();
  x.drop(1, 1);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  try {
    document.dispatchEvent(new Event("visibilitychange"));
    expect(x.sort.active).toBe(false);
    expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
  } finally {
    hidden.mockRestore();
  }
});

it("accepts a touch-fallback index including a ghost removed before drop dispatch", async () => {
  const x = setup();
  const ghost = x.lists[0].children[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  const item = x.lists[0].children[0];
  x.lists[0].append(item);
  // SortableJS computes newIndex while the fallback clone precedes the item,
  // then removes the clone before firing item-moved.
  const reportedIndex = [...x.lists[0].children].indexOf(item);
  expect(reportedIndex).toBe(2);
  ghost.remove();
  x.event(0, "item-moved", { oldIndex: 0, newIndex: reportedIndex });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col: 0, slot: 1 }, x.state, null);
});
it("still rejects a fallback drop with an unrelated order change", async () => {
  const x = setup();
  const ghost = x.lists[0].children[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  ghost.remove();
  x.event(0, "item-moved", { oldIndex: 0, newIndex: 3 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(
    null,
    x.state,
    "native drop index or destination order mismatch",
  );
});

it("accepts a CustomEvent payload as well as HA's plain Event payload", async () => {
  const x = setup();
  x.start();
  const item = x.lists[0].children[0];
  x.lists[0].append(item);
  x.elements[0].dispatchEvent(
    new CustomEvent("item-moved", {
      detail: { oldIndex: 0, newIndex: 1 },
      bubbles: true,
      composed: true,
    }),
  );
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col: 0, slot: 1 }, x.state, null);
});

it("retains the fallback index convention after native clone cleanup", async () => {
  const x = setup();
  const ghost = x.lists[0].children[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  const item = x.lists[0].children[0];
  x.lists[0].append(item);
  const reportedIndex = [...x.lists[0].children].indexOf(item);
  ghost.classList.remove("sortable-fallback");
  ghost.remove();
  x.event(0, "item-moved", { oldIndex: 0, newIndex: reportedIndex });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith({ from: 0, col: 0, slot: 1 }, x.state, null);
});

it("recovers a fallback drag even after its clone loses the fallback marker", async () => {
  vi.useFakeTimers();
  const x = setup();
  const original = [...x.lists[0].children];
  const ghost = original[0].cloneNode(true) as HTMLElement;
  ghost.classList.add("sortable-fallback");
  x.lists[0].append(ghost);
  x.start();
  ghost.classList.remove("sortable-fallback");
  document.dispatchEvent(new Event("pointercancel", { bubbles: true }));
  await vi.runAllTimersAsync();
  expect(x.sort.active).toBe(false);
  expect(ghost.isConnected).toBe(false);
  expect([...x.lists[0].children]).toEqual(original);
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
});

it("rejects a captured layout that no longer matches the mounted lane count", async () => {
  const x = setup();
  x.drop(0, 1);
  x.state.lanes.push([]);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledExactlyOnceWith(null, x.state, expect.any(String));
  expect(x.sort.active).toBe(false);
});
