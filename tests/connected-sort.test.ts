// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
import { ConnectedSort } from "../src/connected-sort";
import { resetNativeChecks } from "../src/native-components";
class FakeSortable extends HTMLElement {
  disabled = true;
  group = "";
  draggableSelector = "";
  handleSelector = "";
  rollback = false;
  options = {};
}
beforeAll(() => customElements.define("ha-sortable", FakeSortable));
afterEach(() => {
  document.body.replaceChildren();
  resetNativeChecks();
});
function setup() {
  let valid = true;
  const onEnd = vi.fn(),
    onStart = vi.fn(),
    state = { lanes: [[0, 1], [2], []] };
  const sort = new ConnectedSort({
    group: "test",
    itemSelector: ".section",
    handleSelector: ".handle",
    snapshot: () => state,
    readItem: (n) => (n.hasAttribute("data-index") ? Number(n.getAttribute("data-index")) : null),
    valid: () => valid,
    onStart,
    onEnd,
  });
  const lists = state.lanes.map((lane) => {
    const list = document.createElement("div");
    for (const i of lane) {
      const item = document.createElement("div");
      item.dataset.index = String(i);
      list.append(item);
    }
    return list;
  });
  const elements = lists.map((list, i) => {
    const el = sort.attach(list, i);
    document.body.append(el);
    sort.enable(el, true);
    return el;
  });
  const event = (col: number, name: string, detail: object = {}) =>
    elements[col].dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  const finish = async () => {
    event(0, "drag-end");
    await Promise.resolve();
  };
  return {
    sort,
    lists,
    elements,
    event,
    finish,
    onEnd,
    onStart,
    state,
    invalidate: () => {
      valid = false;
    },
  };
}
it("starts once and configures rollback", () => {
  const x = setup();
  expect((x.elements[0] as FakeSortable).rollback).toBe(true);
  x.event(0, "drag-start");
  x.event(0, "drag-start");
  expect(x.onStart).toHaveBeenCalledTimes(1);
});
it("reorders within a column", async () => {
  const x = setup();
  x.event(0, "drag-start");
  x.lists[0].append(x.lists[0].children[0]);
  x.event(0, "item-moved", { oldIndex: 0 });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith({ from: 0, col: 0, slot: 1 }, x.state, false);
});
it.each([1, 2])("moves between columns to lane %i", async (col) => {
  const x = setup();
  x.event(0, "drag-start");
  const item = x.lists[0].children[0];
  x.lists[col].append(item);
  x.event(col, "item-added", { data: 0, item });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith({ from: 0, col, slot: col === 1 ? 1 : 0 }, x.state, false);
});
it("rejects stale state", async () => {
  const x = setup();
  x.event(0, "drag-start");
  x.lists[0].append(x.lists[0].children[0]);
  x.event(0, "item-moved", { oldIndex: 0 });
  x.invalidate();
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith(null, x.state, true);
});
it("rejects mismatched identity", async () => {
  const x = setup();
  x.event(0, "drag-start");
  x.event(1, "item-added", { data: 0, item: x.lists[1].children[0] });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith(null, x.state, true);
});
it("ignores nested events", () => {
  const x = setup();
  x.lists[0].dispatchEvent(new CustomEvent("drag-start", { bubbles: true, composed: true }));
  expect(x.onStart).not.toHaveBeenCalled();
});
it("cancels and detaches listeners", async () => {
  const x = setup();
  x.event(0, "drag-start");
  x.sort.detach(x.elements[0]);
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledTimes(1);
  expect(x.onEnd).toHaveBeenCalledWith(null, null, false);
  x.event(0, "drag-start");
  expect(x.onStart).toHaveBeenCalledTimes(1);
});
it("clears all registrations", () => {
  const x = setup();
  x.sort.clear();
  expect(x.sort.lists.size).toBe(0);
  expect(x.elements.every((e) => e.disabled)).toBe(true);
});

it.each([null, "", false, " ", NaN])("rejects an invalid cross-column index: %s", async (data) => {
  const x = setup();
  x.event(0, "drag-start");
  const item = x.lists[0].children[0];
  x.lists[1].append(item);
  x.event(1, "item-added", { data, item });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith(null, x.state, true);
});
it("rejects malformed item references", async () => {
  const x = setup();
  x.event(0, "drag-start");
  x.event(1, "item-added", { data: 0, item: {} });
  await x.finish();
  expect(x.onEnd).toHaveBeenCalledWith(null, x.state, true);
});
