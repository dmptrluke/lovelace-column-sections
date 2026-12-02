// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
import { nativeEvent } from "./native-event";
import { Composition } from "../src/column-sections";
import type { ViewConfig } from "../src/types";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  customElements.define("test-drag-view", Composition);
  customElements.define("hui-sections-view", class extends HTMLElement {});
  customElements.define("hui-section", class extends HTMLElement {});
  customElements.define(
    "ha-sortable",
    class extends HTMLElement {
      disabled = true;
      group = "";
      draggableSelector = "";
      handleSelector = "";
      rollback = false;
      options = {};
    },
  );
  customElements.define(
    "hui-section-edit-mode",
    class extends HTMLElement {
      hass = undefined;
      lovelace = undefined;
      path = undefined;
      isStrategy = false;
      constructor() {
        super();
        const root = this.attachShadow({ mode: "open" });
        root.innerHTML = '<span class="handle"></span><slot></slot>';
      }
    },
  );
});
afterEach(() => document.body.replaceChildren());

function setup() {
  const host = document.createElement("test-drag-view") as Composition;
  let capacity = 3;
  vi.spyOn(host, "capacity").mockImplementation(() => capacity);
  const config: ViewConfig = {
    type: "custom:column-sections",
    sections: [
      { cards: [], column_layout: { desktop: 1 } },
      { cards: [], column_layout: { desktop: 2 } },
    ],
  };
  host.setConfig(config);
  host.path = ["views", 0];
  host.hass = {};
  const saveConfig = vi.fn(async () => {});
  host.lovelace = { config: { views: [config] }, editMode: true, saveConfig };
  const sections = [0, 1].map((index) =>
    Object.assign(document.createElement("hui-section"), {
      path: ["views", 0, "sections", index],
    }),
  );
  host.sections = sections;
  document.body.append(host);
  host.renderView();
  const lists = [...host.root.querySelectorAll<HTMLElement>(".column")];
  const sorts = lists.map((list) => list.parentElement!);
  const item = lists[0].firstElementChild!;
  const placeholder = document.createComment("sort-placeholder");
  const event = (col: number, name: string, detail?: object) =>
    sorts[col].dispatchEvent(nativeEvent(name, detail));
  const start = () => {
    item.after(placeholder);
    Object.assign(item, { placeholder });
    item.classList.add("sortable-ghost", "sortable-chosen");
    event(0, "drag-start");
    lists[1].append(item);
    event(1, "item-added", { data: 0, index: 1, item });
    event(0, "item-removed", { index: 0 });
  };
  const finish = async () => {
    event(0, "drag-end");
    placeholder.replaceWith(item);
    Reflect.deleteProperty(item, "placeholder");
    item.classList.remove("sortable-ghost", "sortable-chosen");
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  return {
    host,
    config,
    sections,
    saveConfig,
    lists,
    sorts,
    item,
    start,
    finish,
    resize: () => {
      capacity = 1;
      host.schedule();
    },
  };
}
it("saves a valid dashboard move after native rollback", async () => {
  const x = setup();
  x.start();
  expect(x.host.drag).toBe(true);
  expect(x.saveConfig).not.toHaveBeenCalled();
  await x.finish();
  expect(x.saveConfig).toHaveBeenCalledTimes(1);
  expect(x.saveConfig).toHaveBeenCalledWith(
    expect.objectContaining({
      views: [
        expect.objectContaining({
          sections: [
            expect.objectContaining({
              column_layout: expect.objectContaining({ desktop: 2, desktop_order: 1 }),
            }),
            expect.objectContaining({
              column_layout: expect.objectContaining({ desktop: 2, desktop_order: 0 }),
            }),
          ],
        }),
      ],
    }),
  );
});
it("defers a changed configuration until native drag ends", async () => {
  const x = setup();
  x.start();
  const config = structuredClone(x.config);
  config.sections![0].column_layout!.desktop = 3;
  x.host.setConfig(config);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [config] } };
  await Promise.resolve();
  expect(x.host.drag).toBe(true);
  expect(x.item.parentElement).toBe(x.lists[1]);
  await x.finish();
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(x.item.parentElement).toBe(x.lists[2]);
});
it("rejects a drop after the responsive profile changes", async () => {
  const x = setup();
  x.start();
  x.resize();
  await Promise.resolve();
  expect(x.host.drag).toBe(true);
  expect(x.host.root.querySelectorAll(".column")).toHaveLength(3);
  await x.finish();
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(x.host.root.querySelectorAll(".column")).toHaveLength(1);
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
});
it("ends edit mode without depending on native completion", async () => {
  const x = setup();
  x.start();
  x.host.lovelace = { ...x.host.lovelace, editMode: false };
  await Promise.resolve();
  expect(x.host.drag).toBe(false);
  expect(x.sorts[0].isConnected).toBe(false);
  expect(x.item.parentElement).toBe(x.lists[0]);
  expect(x.item.classList.contains("sortable-ghost")).toBe(false);
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(x.host.root.querySelector("ha-sortable")).toBeNull();
  expect(x.host.root.querySelector("hui-section-edit-mode")).toBeNull();
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
});
it("tears down a detached view without committing the drag", async () => {
  const x = setup();
  x.start();
  x.host.remove();
  expect(x.host.drag).toBe(false);
  expect(x.host.root.querySelector("ha-sortable")).toBeNull();
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(x.item.classList.contains("sortable-ghost")).toBe(false);
  expect(x.lists[0].childNodes.length).toBe(1);
  document.body.append(x.host);
  await Promise.resolve();
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
  expect(x.item.parentElement).toBe(x.lists[0]);
});

it("reconciles the latest view configuration after an interrupted drag", async () => {
  const x = setup();
  x.start();
  const config = structuredClone(x.config);
  config.sections![0].column_layout!.desktop = 3;
  x.host.setConfig(config);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [config] } };
  window.dispatchEvent(new Event("blur"));
  await Promise.resolve();
  expect(x.host.drag).toBe(false);
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(x.item.parentElement).toBe(x.lists[2]);
  expect(x.item.classList.contains("sortable-ghost")).toBe(false);
  expect(x.lists[0].childNodes.length).toBe(0);
});

it.each([false, true])(
  "preserves a replaced section and rejects its active drop (immediate end: %s)",
  async (immediate) => {
    const x = setup();
    x.start();
    const replacement = Object.assign(document.createElement("hui-section"), {
      path: ["views", 0, "sections", 0],
    });
    x.sections[0].replaceWith(replacement);
    if (!immediate) await Promise.resolve();
    expect(x.host.drag).toBe(true);
    await x.finish();
    expect(x.saveConfig).not.toHaveBeenCalled();
    expect(x.host.drag).toBe(false);
    expect(x.host.sections[0]).toBe(replacement);
    expect(replacement.closest(".section")).toBe(x.item);
    expect(x.item.parentElement).toBe(x.lists[0]);
    expect(x.sections[0].isConnected).toBe(false);
  },
);
