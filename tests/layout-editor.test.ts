// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
import { nativeEvent } from "./native-event";
import { Composition } from "../src/column-sections";
import { createDraft } from "../src/layout";
import type { ViewConfig } from "../src/types";
import type { DashboardConfig, NativeElement } from "../src/ha-types";

const importPicker = vi.fn(async () => {});
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  customElements.define("test-layout-editor", Composition);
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
    },
  );
  customElements.define("hui-dialog-create-section", class extends HTMLElement {});
  customElements.define(
    "hui-sections-view",
    class extends HTMLElement {
      lovelace?: NativeElement["lovelace"];
      path?: NativeElement["path"];
      _createSection() {
        this.dispatchEvent(
          nativeEvent("show-dialog", {
            dialogTag: "hui-dialog-create-section",
            dialogImport: importPicker,
            dialogParams: { lovelace: this.lovelace, containerPath: this.path },
          }),
        );
      }
    },
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  document.body.replaceChildren();
  importPicker.mockReset().mockResolvedValue(undefined);
});
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function setup() {
  const host = document.createElement("test-layout-editor") as Composition;
  vi.spyOn(host, "capacity").mockReturnValue(3);
  const config: ViewConfig = {
    type: "custom:column-sections",
    sections: ["Alpha", "Beta", "Gamma"].map((title) => ({
      title,
      cards: [],
      column_layout: { desktop: 1, tablet: 1 },
    })),
  };
  const dashboard = { views: [config, structuredClone(config)] };
  const saveConfig = vi.fn(async (_config: DashboardConfig) => {});
  host.setConfig(config);
  host.path = ["views", 0];
  host.hass = {};
  host.lovelace = { config: dashboard, editMode: true, urlPath: "test", saveConfig };
  host.sections = config.sections!.map(() => document.createElement("div"));
  document.body.append(host);
  host.renderView();
  const open = () => {
    host.openLayout();
    const dialog = host.root.querySelector<HTMLDialogElement>(".layout-dialog");
    expect(dialog?.open).toBe(true);
    return dialog!;
  };
  return { host, config, dashboard, saveConfig, open };
}
const button = (dialog: HTMLElement, label: string) =>
  dialog.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]')!;
const save = (dialog: HTMLElement) => dialog.querySelector<HTMLButtonElement>(".layout-save")!;
const labels = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll(".layout-item-title")].map((el) => el.textContent);
const status = (dialog: HTMLElement) => dialog.querySelector(".layout-status")?.textContent;
const choose = (dialog: HTMLElement, profile: string) =>
  [...dialog.querySelectorAll<HTMLButtonElement>(".layout-tabs button")]
    .find((b) => b.textContent === profile)!
    .click();
const count = (dialog: HTMLElement, n: number) => {
  const select = dialog.querySelector<HTMLSelectElement>(".layout-count select")!;
  select.value = String(n);
  select.dispatchEvent(new Event("change"));
};

it("cancels without mutating configuration and opens a fresh draft", async () => {
  const x = setup(),
    before = structuredClone(x.config),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  dialog.querySelector<HTMLButtonElement>(".layout-cancel")!.click();
  expect(x.host.root.querySelector("dialog")).toBeNull();
  expect(x.config).toEqual(before);
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(labels(x.open())).toEqual(["Alpha", "Beta", "Gamma"]);
  await flush();
});
it("closes an unchanged draft without saving", () => {
  const x = setup(),
    dialog = x.open();
  save(dialog).click();
  expect(x.saveConfig).not.toHaveBeenCalled();
  expect(dialog.isConnected).toBe(false);
});
it("preserves separate profiles and section membership when saving", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  choose(dialog, "Tablet");
  button(dialog, "Move Beta right").click();
  count(dialog, 1);
  expect(labels(dialog)).toEqual(["Alpha", "Gamma", "Beta"]);
  choose(dialog, "Desktop");
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  button(dialog, "Remove Column 3").click();
  save(dialog).click();
  await flush();
  expect(x.saveConfig).toHaveBeenCalledTimes(1);
  const saved = x.saveConfig.mock.calls[0][0] as { views: ViewConfig[] };
  expect(createDraft(saved.views[0])).toEqual({
    desktop: [[1, 0, 2], []],
    tablet: [[0, 2, 1]],
    mobile: [[0, 1, 2]],
  });
  expect(saved.views[1]).toEqual(x.dashboard.views[1]);
  expect(dialog.isConnected).toBe(false);
});
it("preserves focus on repeated arrow movement and retains stable profile controls", () => {
  const x = setup(),
    dialog = x.open();
  const tabs = [...dialog.querySelectorAll(".layout-tabs button")];
  const first = button(dialog, "Move Alpha down");
  first.focus();
  first.click();
  const next = button(dialog, "Move Alpha down");
  expect(next).not.toBe(first);
  expect(x.host.root.activeElement).toBe(next);
  next.click();
  expect(labels(dialog)).toEqual(["Beta", "Gamma", "Alpha"]);
  expect(x.host.root.activeElement).toBe(button(dialog, "Move Alpha up"));
  expect([...dialog.querySelectorAll(".layout-tabs button")]).toEqual(tabs);
});
it("ignores section and column actions from a replaced draft board", () => {
  const x = setup(),
    dialog = x.open();
  const oldMove = button(dialog, "Move Alpha down");
  const oldRemove = button(dialog, "Remove Column 2");
  oldMove.click();
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  expect(oldMove.isConnected).toBe(false);
  expect(oldRemove.isConnected).toBe(false);
  oldMove.click();
  oldRemove.click();
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  expect(dialog.querySelectorAll(".layout-list")).toHaveLength(3);
  choose(dialog, "Tablet");
  expect(labels(dialog)).toEqual(["Alpha", "Beta", "Gamma"]);
  expect(dialog.querySelectorAll(".layout-list")).toHaveLength(2);
  oldMove.click();
  oldRemove.click();
  expect(labels(dialog)).toEqual(["Alpha", "Beta", "Gamma"]);
  expect(dialog.querySelectorAll(".layout-list")).toHaveLength(2);
  expect(x.saveConfig).not.toHaveBeenCalled();
});
it("closes the session when switching to an identical view at another path", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  x.host.path = ["views", 1];
  x.host.setConfig(x.dashboard.views[1]);
  await flush();
  expect(dialog.isConnected).toBe(false);
  save(dialog).click();
  expect(x.saveConfig).not.toHaveBeenCalled();
});
it("closes the session when the view's logical URL path changes at the same index", async () => {
  const x = setup(),
    dialog = x.open();
  const changed = { ...x.config, path: "another" };
  x.host.setConfig(changed);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [changed, x.dashboard.views[1]] } };
  await flush();
  expect(dialog.isConnected).toBe(false);
});
it("preserves baseline labels and disables saving after a target configuration change", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  const changed = structuredClone(x.config);
  changed.sections![0].title = "External change";
  x.host.setConfig(changed);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [changed, x.dashboard.views[1]] } };
  await flush();
  expect(dialog.isConnected).toBe(true);
  expect(save(dialog).disabled).toBe(true);
  expect(status(dialog)).toContain("Dashboard changed");
  choose(dialog, "Mobile");
  expect(labels(dialog)).toEqual(["Alpha", "Beta", "Gamma"]);
  save(dialog).click();
  expect(x.saveConfig).not.toHaveBeenCalled();
});
it("retains the draft across temporarily incomplete section content", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  const sections = x.host.sections.slice();
  x.host.sections = sections.slice(0, 1);
  await flush();
  expect(dialog.isConnected).toBe(true);
  expect(save(dialog).disabled).toBe(true);
  x.host.sections = sections;
  await flush();
  expect(save(dialog).disabled).toBe(false);
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
});
it("accepts reordered configuration keys and preserves unrelated dashboard edits", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  const equivalent = { sections: x.config.sections!, type: x.config.type };
  const other = { ...x.dashboard.views[1], title: "Updated elsewhere" };
  x.host.setConfig(equivalent);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [equivalent, other] } };
  await flush();
  expect(save(dialog).disabled).toBe(false);
  save(dialog).click();
  await flush();
  expect(x.saveConfig.mock.calls[0][0]).toEqual(
    expect.objectContaining({ views: [expect.anything(), other] }),
  );
});
it("disables all editing controls during a save and retains the draft on failure", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  let reject!: (reason: Error) => void;
  x.saveConfig.mockImplementationOnce(
    () =>
      new Promise<void>((_, fail) => {
        reject = fail;
      }),
  );
  save(dialog).click();
  expect([...dialog.querySelectorAll<HTMLButtonElement>("button")].every((b) => b.disabled)).toBe(
    true,
  );
  expect(dialog.querySelector("select")?.disabled).toBe(true);
  expect(status(dialog)).toContain("Saving");
  reject(Error("backend unavailable"));
  await flush();
  expect(dialog.isConnected).toBe(true);
  expect(dialog.querySelector(".layout-error")?.textContent).toContain("backend unavailable");
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  expect(save(dialog).disabled).toBe(false);
  save(dialog).click();
  await flush();
  expect(x.saveConfig).toHaveBeenCalledTimes(2);
  expect(dialog.isConnected).toBe(false);
});
it("rechecks readiness after a failed save", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  let reject!: (reason: Error) => void;
  x.saveConfig.mockImplementationOnce(
    () =>
      new Promise<void>((_, fail) => {
        reject = fail;
      }),
  );
  save(dialog).click();
  x.host.sections = [];
  reject(Error("backend failure"));
  await flush();
  expect(save(dialog).disabled).toBe(true);
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
});
it("disposes an in-flight session on disconnect without publishing a stale error", async () => {
  const x = setup(),
    dialog = x.open();
  button(dialog, "Move Alpha down").click();
  let reject!: (reason: Error) => void;
  x.saveConfig.mockImplementationOnce(
    () =>
      new Promise<void>((_, fail) => {
        reject = fail;
      }),
  );
  save(dialog).click();
  x.host.remove();
  expect(dialog.isConnected).toBe(false);
  document.body.append(x.host);
  x.host.notice.textContent = "New session";
  reject(Error("old save failure"));
  await flush();
  expect(x.host.notice.textContent).toBe("New session");
  expect(labels(x.open())).toEqual(["Alpha", "Beta", "Gamma"]);
});
it("closes an editing session when edit mode exits", async () => {
  const x = setup(),
    dialog = x.open();
  x.host.lovelace = { ...x.host.lovelace, editMode: false };
  await flush();
  expect(dialog.isConnected).toBe(false);
});
it("does not reconstruct the draft board for a no-op native drag", async () => {
  const x = setup(),
    dialog = x.open();
  const list = dialog.querySelector(".layout-list")!;
  const sort = list.parentElement!;
  const item = list.firstElementChild!;
  sort.dispatchEvent(nativeEvent("drag-start"));
  expect([...dialog.querySelectorAll<HTMLButtonElement>("button")].every((b) => b.disabled)).toBe(
    true,
  );
  expect(dialog.querySelector("select")?.disabled).toBe(true);
  expect(dialog.querySelector<HTMLElement>(".layout-handle")?.hidden).toBe(false);
  sort.dispatchEvent(nativeEvent("drag-end"));
  await flush();
  expect(list.firstElementChild).toBe(item);
  expect(list.parentElement).toBe(sort);
  expect(save(dialog).disabled).toBe(false);
  expect(button(dialog, "Move Alpha down").disabled).toBe(false);
  expect(button(dialog, "Move Alpha up").disabled).toBe(true);
  expect(dialog.querySelector("select")?.disabled).toBe(false);
});
it("applies a native draft move only after rollback", async () => {
  const x = setup(),
    dialog = x.open();
  const list = dialog.querySelector(".layout-list")!,
    sort = list.parentElement!;
  const item = list.firstElementChild!,
    placeholder = document.createComment("placeholder");
  item.after(placeholder);
  sort.dispatchEvent(nativeEvent("drag-start"));
  list.append(item);
  sort.dispatchEvent(nativeEvent("item-moved", { oldIndex: 0, newIndex: 2 }));
  sort.dispatchEvent(nativeEvent("drag-end"));
  placeholder.replaceWith(item);
  await flush();
  expect(labels(dialog)).toEqual(["Beta", "Gamma", "Alpha"]);
  expect(x.saveConfig).not.toHaveBeenCalled();
});
it("allows retrying a failed native section picker import", async () => {
  const x = setup();
  const listener = vi.fn();
  x.host.addEventListener("show-dialog", listener);
  importPicker.mockRejectedValueOnce(Error("temporary import failure"));
  await x.host.addSection(0);
  await flush();
  expect(x.host.notice.textContent).toContain("temporary import failure");
  expect(x.host.root.querySelector<HTMLButtonElement>(".column-add")?.disabled).toBe(false);
  await x.host.addSection(0);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(x.host.notice.textContent).toBe("");
});

it("keeps stale drafts locally draggable while preventing persistence", async () => {
  const x = setup(),
    dialog = x.open();
  const changed = structuredClone(x.config);
  changed.sections![0].title = "External change";
  x.host.setConfig(changed);
  x.host.lovelace = { ...x.host.lovelace, config: { views: [changed, x.dashboard.views[1]] } };
  await flush();
  const list = dialog.querySelector(".layout-list")!,
    sort = list.parentElement!;
  const item = list.firstElementChild!,
    placeholder = document.createComment("placeholder");
  expect((sort as HTMLElement & { disabled: boolean }).disabled).toBe(false);
  expect(dialog.querySelector<HTMLElement>(".layout-handle")?.hidden).toBe(false);
  item.after(placeholder);
  sort.dispatchEvent(nativeEvent("drag-start"));
  list.append(item);
  sort.dispatchEvent(nativeEvent("item-moved", { oldIndex: 0, newIndex: 2 }));
  sort.dispatchEvent(nativeEvent("drag-end"));
  placeholder.replaceWith(item);
  await flush();
  expect(labels(dialog)).toEqual(["Beta", "Gamma", "Alpha"]);
  expect(save(dialog).disabled).toBe(true);
  expect(status(dialog)).toContain("Dashboard changed");
  button(dialog, "Move Alpha up").click();
  expect(labels(dialog)).toEqual(["Beta", "Alpha", "Gamma"]);
  expect(x.saveConfig).not.toHaveBeenCalled();
});
it("restores column movement focus at the new column position", () => {
  const x = setup(),
    dialog = x.open();
  const first = button(dialog, "Move Column 1 right");
  first.focus();
  first.click();
  expect(x.host.root.activeElement).toBe(button(dialog, "Move Column 2 right"));
  button(dialog, "Move Column 2 right").click();
  const lists = [...dialog.querySelectorAll<HTMLElement>(".layout-list")];
  expect(lists.map((list) => labels(list))).toEqual([[], [], ["Alpha", "Beta", "Gamma"]]);
  expect(x.host.root.activeElement).toBe(button(dialog, "Move Column 3 left"));
});
it.each([false, true])(
  "restores focus to the layout toolbar after close (save: %s)",
  async (persist) => {
    const x = setup(),
      dialog = x.open();
    await flush();
    const toolbar = x.host.root.querySelector<HTMLButtonElement>(".layout-open")!;
    expect(toolbar.disabled).toBe(true);
    if (persist) {
      button(dialog, "Move Alpha down").click();
      save(dialog).click();
    } else dialog.querySelector<HTMLButtonElement>(".layout-cancel")!.click();
    await flush();
    expect(dialog.isConnected).toBe(false);
    expect(toolbar.disabled).toBe(false);
    expect(x.host.root.activeElement).toBe(toolbar);
  },
);
it("does not restore focus to an old toolbar after navigating away", async () => {
  const x = setup(),
    dialog = x.open();
  await flush();
  const toolbar = x.host.root.querySelector<HTMLButtonElement>(".layout-open")!;
  const focus = vi.spyOn(toolbar, "focus");
  x.host.path = ["views", 1];
  x.host.setConfig(x.dashboard.views[1]);
  await flush();
  expect(dialog.isConnected).toBe(false);
  expect(focus).not.toHaveBeenCalled();
});

it("uses the native section handle exception and scroll surface for swipe navigation", () => {
  const x = setup(),
    dialog = x.open();
  expect(dialog.querySelector(".layout-board")?.matches(".ha-scrollbar")).toBe(true);
  for (const handle of dialog.querySelectorAll(".layout-handle"))
    expect(handle.matches(".section-actions .handle")).toBe(true);
});

it("opens the native picker from the actual Add section button and saves into its column", async () => {
  const x = setup();
  const listener = vi.fn();
  x.host.addEventListener("show-dialog", listener);
  const buttons = [...x.host.root.querySelectorAll<HTMLButtonElement>(".column-add")];
  expect(buttons).toHaveLength(3);
  buttons[1].click();
  await flush();
  expect(listener).toHaveBeenCalledTimes(1);
  const { lovelace, containerPath } = listener.mock.calls[0][0].detail.dialogParams;
  expect(containerPath).toEqual(["views", 0]);
  const proposed = structuredClone(lovelace.config);
  proposed.views[0].sections.push({ cards: [{ type: "heading", heading: "New section" }] });
  await lovelace.saveConfig(proposed);
  expect(x.saveConfig).toHaveBeenCalledTimes(1);
  expect(x.saveConfig.mock.calls[0][0]).toEqual(
    expect.objectContaining({
      views: [
        expect.objectContaining({
          sections: expect.arrayContaining([
            expect.objectContaining({
              cards: [{ type: "heading", heading: "New section" }],
              column_layout: expect.objectContaining({ desktop: 2 }),
            }),
          ]),
        }),
        x.dashboard.views[1],
      ],
    }),
  );
});

it("opens the editor and adds the first section in a view without sections", async () => {
  const x = setup();
  const empty: ViewConfig = { type: "custom:column-sections" };
  x.host.setConfig(empty);
  x.host.sections = [];
  x.host.lovelace = { ...x.host.lovelace, config: { views: [empty, x.dashboard.views[1]] } };
  await flush();
  const dialog = x.open();
  expect(labels(dialog)).toEqual([]);
  dialog.querySelector<HTMLButtonElement>(".layout-cancel")!.click();
  await flush();
  const listener = vi.fn();
  x.host.addEventListener("show-dialog", listener);
  x.host.root.querySelectorAll<HTMLButtonElement>(".column-add")[1].click();
  await flush();
  expect(listener).toHaveBeenCalledTimes(1);
  const { lovelace } = listener.mock.calls[0][0].detail.dialogParams;
  const proposed = structuredClone(lovelace.config);
  expect(proposed.views[0].sections).toEqual([]);
  proposed.views[0].sections.push({ cards: [] });
  await lovelace.saveConfig(proposed);
  expect(x.saveConfig).toHaveBeenCalledExactlyOnceWith({
    views: [
      {
        ...empty,
        sections: [
          {
            cards: [],
            column_layout: {
              desktop: 2,
              desktop_order: 0,
              tablet: 1,
              tablet_order: 0,
              mobile: 1,
              mobile_order: 0,
            },
          },
        ],
      },
      x.dashboard.views[1],
    ],
  });
  expect(empty).not.toHaveProperty("sections");
});
