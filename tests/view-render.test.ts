// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
import { Composition } from "../src/column-sections";
import type { ViewConfig } from "../src/types";
import type { ConfigPath } from "../src/ha-types";

let resize: (entries: Pick<ResizeObserverEntry, "contentRect">[]) => void;
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: typeof resize) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  customElements.define("test-render-view", Composition);
  customElements.define(
    "hui-section",
    class extends HTMLElement {
      path?: ConfigPath;
    },
  );
  customElements.define("hui-sections-view", class extends HTMLElement {});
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
        this.attachShadow({ mode: "open" }).innerHTML = '<span class="handle"></span><slot></slot>';
      }
    },
  );
  for (const tag of ["hui-view-header", "hui-view-footer"])
    customElements.define(
      tag,
      class extends HTMLElement {
        hass = undefined;
        lovelace = undefined;
        path = undefined;
        config = undefined;
        badges = [];
      },
    );
});
afterEach(() => document.body.replaceChildren());
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const makeSection = (index: number) =>
  Object.assign(document.createElement("hui-section"), {
    path: ["views", 0, "sections", index],
  });
function setup(editMode = false, gap = 32) {
  const host = document.createElement("test-render-view") as Composition;
  let width = 1200;
  Object.defineProperty(host, "clientWidth", { get: () => width });
  host.page.style.padding = "0 " + gap + "px";
  host.grid.style.columnGap = gap + "px";
  host.style.setProperty("--column-min-width", "320px");
  const config: ViewConfig = {
    type: "custom:column-sections",
    sections: [
      { cards: [], column_layout: { desktop: 1 } },
      { cards: [], column_layout: { desktop: 2 } },
      { cards: [], column_layout: { desktop: 3 } },
    ],
  };
  host.setConfig(config);
  host.path = ["views", 0];
  host.hass = {};
  const saveConfig = vi.fn(async () => {});
  host.lovelace = { config: { views: [config] }, editMode, saveConfig };
  const sections = [0, 1, 2].map(makeSection);
  host.sections = sections;
  document.body.append(host);
  host.renderView();
  const changeWidth = (w: number, height = 200) => {
    width = w;
    resize([{ contentRect: { width, height } as DOMRectReadOnly }]);
  };
  return { host, config, sections, changeWidth, saveConfig };
}
it("ignores height-only changes and width changes within a profile", async () => {
  const x = setup();
  await flush();
  const render = vi.spyOn(x.host, "renderView");
  x.changeWidth(1200, 400);
  await flush();
  x.changeWidth(1200, 800);
  await flush();
  x.changeWidth(1150);
  await flush();
  expect(render).not.toHaveBeenCalled();
  x.changeWidth(700);
  await flush();
  expect(render).toHaveBeenCalledTimes(1);
  expect(x.host.root.querySelectorAll(".column")).toHaveLength(1);
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
});
it("uses computed padding and gap at responsive thresholds", () => {
  const x = setup(false, 20);
  x.changeWidth(1020);
  expect(x.host.capacity()).toBe(2);
  x.changeWidth(1040);
  expect(x.host.capacity()).toBe(3);
});
it.each([false, true])("adopts HA section replacement in edit mode %s", async (editMode) => {
  const x = setup(editMode);
  await flush();
  const old = x.sections[0],
    replacement = makeSection(0);
  const wrapper = old.closest(".section");
  old.replaceWith(replacement);
  await flush();
  expect(x.host.sections[0]).toBe(replacement);
  expect(x.host._wrappers.has(old)).toBe(false);
  expect(replacement.closest(".section")).toBe(wrapper);
  x.host.lovelace = { ...x.host.lovelace, editMode: !editMode };
  await flush();
  expect(replacement.getRootNode()).toBe(x.host.root);
  expect(old.isConnected).toBe(false);
  expect(x.host.sections[0]).toBe(replacement);
});
it("adopts replacement before a synchronous edit transition", async () => {
  const x = setup(true);
  await flush();
  const replacement = makeSection(0);
  x.sections[0].replaceWith(replacement);
  x.host.lovelace = { ...x.host.lovelace, editMode: false };
  x.host.renderView();
  expect(x.host.sections[0]).toBe(replacement);
  expect(replacement.getRootNode()).toBe(x.host.root);
  expect(x.sections[0].isConnected).toBe(false);
});
it("removes obsolete wrappers before the new section array arrives", async () => {
  const x = setup();
  await flush();
  const config = { ...x.config, sections: x.config.sections!.slice(0, 1) };
  x.host.setConfig(config);
  await flush();
  expect(x.host.root.querySelectorAll(".section")).toHaveLength(1);
  expect(x.host._wrappers.size).toBe(1);
  expect(x.sections[1].isConnected).toBe(false);
  expect(x.sections[2].isConnected).toBe(false);
});
it("preserves section identity across edit transitions and reconnect", async () => {
  const x = setup();
  await flush();
  for (const mode of [true, false, true]) {
    x.host.lovelace = { ...x.host.lovelace, editMode: mode };
    await flush();
    for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
  }
  x.host.remove();
  document.body.append(x.host);
  await flush();
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
  const replacement = makeSection(1);
  x.sections[1].replaceWith(replacement);
  await flush();
  expect(x.host.sections[1]).toBe(replacement);
});
it("ignores a stale wrapper replacement when HA supplies a new array", async () => {
  const x = setup();
  await flush();
  const stale = makeSection(0),
    fresh = makeSection(0);
  x.sections[0].replaceWith(stale);
  x.host.sections = [fresh, ...x.sections.slice(1)];
  await flush();
  expect(x.host.sections[0]).toBe(fresh);
  expect(stale.isConnected).toBe(false);
  expect(fresh.getRootNode()).toBe(x.host.root);
});
it("does not recreate native chrome on an unchanged render", async () => {
  const x = setup();
  await flush();
  const header = x.host.header,
    footer = x.host.nativeFooter;
  x.host.schedule();
  await flush();
  expect(x.host.header).toBe(header);
  expect(x.host.nativeFooter).toBe(footer);
});

it("reconciles a changed responsive profile even at the same host width", async () => {
  const x = setup();
  await flush();
  x.changeWidth(1200);
  await flush();
  const capacity = vi.spyOn(x.host, "capacity").mockReturnValue(2);
  x.changeWidth(1200, 300);
  await flush();
  expect(capacity).toHaveBeenCalled();
  expect(x.host.root.querySelectorAll(".column")).toHaveLength(2);
  for (const section of x.sections) expect(section.getRootNode()).toBe(x.host.root);
});
it("renders duplicate section elements only once", async () => {
  const x = setup();
  x.host.sections = [x.sections[0], x.sections[0], x.sections[2]];
  await flush();
  expect(x.host.root.querySelectorAll(".section")).toHaveLength(2);
  expect(x.host._wrappers.size).toBe(2);
  expect(x.sections[1].isConnected).toBe(false);
});
