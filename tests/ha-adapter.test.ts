// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { nativeEvent } from "./native-event";
import {
  sectionState,
  sectionAppendFromDialog,
  updateView,
  getSaveContext,
  captureSaveContext,
  currentTarget,
  createSectionLovelace,
  openNativeSection,
  watchUpdate,
  setHass,
  sectionEditor,
  available,
  reportFailure,
} from "../src/ha-adapter";
import type { SaveHost, AdapterHost, NativeElement } from "../src/ha-types";
it("waits for native sections and rejects duplicates", () => {
  const a = document.createElement("div"),
    b = document.createElement("div");
  const host = {
    config: { sections: [{}, {}] },
    _path: ["views", 0],
    _sections: [a],
  };
  expect(sectionState(host).ready).toBe(false);
  host._sections = [a, a];
  expect(sectionState(host).ready).toBe(false);
  host._sections = [a, b];
  expect(sectionState(host).ready).toBe(true);
});
it("allows only an appended section", () => {
  const base = { views: [{ path: "test", sections: [{ cards: [] }] }] },
    next = structuredClone(base);
  next.views[0].sections.push({ cards: [] });
  expect(sectionAppendFromDialog(base, next, ["views", 0])).toEqual({ cards: [] });
  next.views[0].path = "changed";
  expect(() => sectionAppendFromDialog(base, next, ["views", 0])).toThrow(/outside/);
});
it("refuses saving outside edit mode", async () => {
  const saveConfig = vi.fn(),
    host: SaveHost = {
      isConnected: true,
      connection: 1,
      _edit: false,
      saving: false,
      notice: { textContent: "" },
      _lovelace: { saveConfig, config: {} },
      _path: [],
      _sections: [],

      schedule: vi.fn(),
    };
  expect(await updateView(host, () => true)).toBe(false);
  expect(saveConfig).not.toHaveBeenCalled();
});
it("saves a cloned view", async () => {
  const config = { views: [{ path: "test", sections: [] }] },
    saveConfig = vi.fn(async () => {}),
    schedule = vi.fn();
  const host: SaveHost = {
    isConnected: true,
    connection: 1,
    _edit: true,
    saving: false,
    notice: { textContent: "" },
    _lovelace: { saveConfig, config },
    _path: ["views", 0],
    config: config.views[0],
    _sections: [],

    schedule,
  };
  expect(
    await updateView(host, (v) => {
      v.title = "new";
      return true;
    }),
  ).toBe(true);
  expect(saveConfig).toHaveBeenCalledWith({
    views: [{ path: "test", sections: [], title: "new" }],
  });
  expect(config.views[0]).not.toHaveProperty("title");
  expect(host.saving).toBe(false);
  expect(schedule).toHaveBeenCalled();
});

it("rejects an invalid dashboard path", async () => {
  const config = { views: [{ path: "test", sections: [] }] };
  const saveConfig = vi.fn();
  const host: SaveHost = {
    isConnected: true,
    connection: 1,
    _edit: true,
    saving: false,
    notice: { textContent: "" },
    _lovelace: { saveConfig, config },
    _path: ["views", 1],
    config: config.views[0],
    _sections: [],

    schedule: vi.fn(),
  };
  expect(await updateView(host, () => true)).toBe(false);
  expect(saveConfig).not.toHaveBeenCalled();
  expect(host.saving).toBe(false);
});
it("rejects a malformed section configuration", () => {
  const base = { views: [{ path: "test", sections: [] }] };
  const proposed = { views: [{ path: "test", sections: [null] }] };
  expect(() => sectionAppendFromDialog(base, proposed, ["views", 0])).toThrow(/Unexpected/);
});

function adapter(): AdapterHost & HTMLElement {
  const config = {
    views: [
      { type: "custom:column-sections", sections: [{ cards: [] }] },
      { title: "Other", sections: [] },
    ],
  };
  const section = Object.assign(document.createElement("div"), {
    path: ["views", 0, "sections", 0],
  });
  return Object.assign(document.createElement("div"), {
    config: config.views[0],
    _sections: [section],

    _edit: true,
    _path: ["views", 0],
    _lovelace: { config, urlPath: "test", saveConfig: vi.fn(async () => {}), showToast: vi.fn() },
    saving: false,
    notice: { textContent: "" },
    schedule: vi.fn(),
    _hass: {},

    nativeSubscription: undefined,
    nativeFailures: new Map(),
    connection: 1,
  });
}
it("rejects equal-length sections from the wrong view", () => {
  const host = adapter();
  Object.assign(host._sections[0] as HTMLElement, { path: ["views", 1, "sections", 0] });
  expect(sectionState(host).ready).toBe(false);
});
it("rejects stale pathless views and missing configuration paths", () => {
  const host = adapter();
  expect(getSaveContext(host)).toBeDefined();
  host._path = ["views", 1];
  expect(getSaveContext(host)).toBeUndefined();
  host._path = ["views", 0];
  host.config = { sections: [{ title: "stale" }] };
  expect(getSaveContext(host)).toBeUndefined();
});
it("rejects a stale dashboard path after views are reordered", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    host._lovelace!.config = {
      views: [{ title: "Other", sections: [] }, { title: "Middle" }, host.config],
    };
    expect(getSaveContext(host)).toBeUndefined();
    expect(await updateView(host, () => true)).toBe(false);
    expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();
  } finally {
    host.remove();
  }
});
it("saves only the relocated view once its section paths are updated", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    const original = host.config!;
    const other = { title: "Other", sections: [] };
    const middle = { title: "Middle" };
    host._lovelace!.config = { views: [other, middle, original] };
    host._path = ["views", 2];
    expect(sectionState(host).ready).toBe(false);
    expect(await updateView(host, () => true)).toBe(false);
    expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();

    Object.assign(host._sections[0] as HTMLElement, { path: ["views", 2, "sections", 0] });
    expect(sectionState(host).ready).toBe(true);
    expect(
      await updateView(host, (view) => {
        view.title = "Relocated";
      }),
    ).toBe(true);
    expect(host._lovelace?.saveConfig).toHaveBeenCalledTimes(1);
    expect(host._lovelace?.saveConfig).toHaveBeenCalledWith({
      views: [other, middle, { ...original, title: "Relocated" }],
    });
    expect(original.title).toBeUndefined();
  } finally {
    host.remove();
  }
});
it("rejects a native section picker opened before the target view was reordered", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    const bridge = createSectionLovelace(host, "desktop", 0);
    const proposed = structuredClone(bridge.config!) as { views: { sections: unknown[] }[] };
    proposed.views[0].sections.push({ cards: [] });
    const target = captureSaveContext(host)!;
    host._lovelace!.config = {
      views: [{ title: "Other", sections: [] }, { title: "Middle" }, host.config],
    };
    host._path = ["views", 2];
    Object.assign(host._sections[0] as HTMLElement, { path: ["views", 2, "sections", 0] });
    expect(getSaveContext(host)).toBeDefined();
    expect(currentTarget(host, target)).toBe(false);
    await bridge.saveConfig!(proposed);
    expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();
    expect(host._lovelace?.showToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("Dashboard changed") }),
    );
  } finally {
    host.remove();
  }
});
it("rejects a save after disconnection", async () => {
  const host = adapter();
  expect(await updateView(host, () => true)).toBe(false);
  expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();
});
it("reports a failed save and releases the save lock", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    host._lovelace!.saveConfig = vi.fn(async () => {
      throw Error("backend failure");
    });
    expect(
      await updateView(host, (view) => {
        view.title = "changed";
      }),
    ).toBe(false);
    expect(host.notice.textContent).toContain("backend failure");
    expect(host.saving).toBe(false);
    expect(host.config?.title).toBeUndefined();
  } finally {
    host.remove();
  }
});
it.each([
  { cards: [{ type: "heading", heading: "Manual" }] },
  { strategy: { type: "entities", entities: ["sensor.test"] } },
  { cards: [], column_layout: { region: "footer", desktop: 1, custom: "keep" } },
])("places a native picker result exactly once: %j", async (section) => {
  const host = adapter();
  document.body.append(host);
  try {
    const bridge = createSectionLovelace(host, "desktop", 1);
    const proposed = structuredClone(bridge.config!) as { views: { sections: unknown[] }[] };
    proposed.views[0].sections.push(section);
    expect(bridge.config).not.toBe(host._lovelace?.config);
    await bridge.saveConfig!(proposed);
    await bridge.saveConfig!(proposed);
    expect(host._lovelace?.saveConfig).toHaveBeenCalledTimes(1);
    expect(host._lovelace?.saveConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        views: expect.arrayContaining([
          expect.objectContaining({
            sections: expect.arrayContaining([
              expect.objectContaining({ column_layout: expect.objectContaining({ desktop: 2 }) }),
            ]),
          }),
        ]),
      }),
    );
  } finally {
    host.remove();
  }
});
it("preserves unrelated view changes made while the picker was open", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    const bridge = createSectionLovelace(host, "desktop", 0);
    const proposed = structuredClone(bridge.config!) as { views: { sections: unknown[] }[] };
    proposed.views[0].sections.push({ cards: [] });
    const latest = structuredClone(host._lovelace!.config!) as {
      views: { title?: string; sections: unknown[] }[];
    };
    latest.views[1].title = "Changed elsewhere";
    host._lovelace = { ...host._lovelace, config: latest };
    await bridge.saveConfig!(proposed);
    expect(host._lovelace.saveConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        views: expect.arrayContaining([expect.objectContaining({ title: "Changed elsewhere" })]),
      }),
    );
  } finally {
    host.remove();
  }
});
it("rejects picker saves after the target view changes", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    const bridge = createSectionLovelace(host, "desktop", 0);
    const proposed = structuredClone(bridge.config!) as { views: { sections: unknown[] }[] };
    proposed.views[0].sections.push({ cards: [] });
    host.config!.title = "Changed";
    await bridge.saveConfig!(proposed);
    expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();
    expect(host.notice.textContent).toContain("Dashboard changed");
  } finally {
    host.remove();
  }
});
it("does not propagate component instance failures to other views", () => {
  const first = adapter(),
    second = adapter();
  reportFailure(first, "hui-view-header", Error("bad header"));
  expect(first.nativeFailures.get("hui-view-header")).toBe("bad header");
  expect(second.nativeFailures.size).toBe(0);
  expect(available(first, "hui-view-header")).toBe(false);
});
it("keeps a callback registered after an error-only update observer", async () => {
  const host = adapter();
  const el: NativeElement = document.createElement("div");
  document.body.append(host, el);
  try {
    let resolve!: () => void;
    el.updateComplete = new Promise<void>((done) => {
      resolve = done;
    });
    const callback = vi.fn();
    watchUpdate(el, host, "hui-section-edit-mode");
    watchUpdate(el, host, "hui-section-edit-mode", callback);
    resolve();
    await el.updateComplete;
    expect(callback).toHaveBeenCalledTimes(1);
  } finally {
    host.remove();
    el.remove();
  }
});

let finishImport: (() => void) | undefined;
function registerPicker() {
  if (customElements.get("hui-sections-view")) return;
  customElements.define(
    "hui-sections-view",
    class extends HTMLElement {
      lovelace?: NativeElement["lovelace"];
      path?: NativeElement["path"];
      _createSection() {
        this.dispatchEvent(
          nativeEvent("show-dialog", {
            dialogTag: "hui-dialog-create-section",
            dialogImport: () =>
              new Promise<void>((resolve) => {
                finishImport = () => {
                  if (!customElements.get("hui-dialog-create-section"))
                    customElements.define(
                      "hui-dialog-create-section",
                      class extends HTMLElement {},
                    );
                  resolve();
                };
              }),
            dialogParams: { lovelace: this.lovelace, containerPath: this.path },
          }),
        );
      }
    },
  );
}
async function pendingPicker(host: AdapterHost) {
  registerPicker();
  finishImport = undefined;
  const result = openNativeSection(host, "desktop", 0);
  // Loading an already registered view yields one microtask.
  await Promise.resolve();
  expect(finishImport).toBeTypeOf("function");
  return { result, finish: finishImport! };
}
it("opens the native dialog only after it registers", async () => {
  const host = adapter(),
    listener = vi.fn();
  document.body.append(host);
  host.addEventListener("show-dialog", listener);
  try {
    const pending = await pendingPicker(host);
    expect(listener).not.toHaveBeenCalled();
    pending.finish();
    expect(await pending.result).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].detail.dialogParams.containerPath).toEqual(["views", 0]);
  } finally {
    host.remove();
  }
});
it("cancels opening the native picker when the view changes during loading", async () => {
  const host = adapter(),
    listener = vi.fn();
  document.body.append(host);
  host.addEventListener("show-dialog", listener);
  try {
    const pending = await pendingPicker(host);
    host._path = ["views", 1];
    pending.finish();
    expect(await pending.result).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  } finally {
    host.remove();
  }
});
it("rejects a dialog save from an earlier view connection", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    const bridge = createSectionLovelace(host, "desktop", 0);
    const proposed = structuredClone(bridge.config!) as { views: { sections: unknown[] }[] };
    proposed.views[0].sections.push({ cards: [] });
    host.remove();
    document.body.append(host);
    host.connection++;
    await bridge.saveConfig!(proposed);
    expect(host._lovelace?.saveConfig).not.toHaveBeenCalled();
    expect(host.notice.textContent).toBe("");
    expect(host._lovelace?.showToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Dashboard changed"),
      }),
    );
  } finally {
    host.remove();
  }
});
it("blocks concurrent layout saves and releases the lock", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    let finish!: () => void;
    host._lovelace!.saveConfig = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const saving = updateView(host, (view) => {
      view.title = "first";
    });
    expect(host.saving).toBe(true);
    expect(
      await updateView(host, (view) => {
        view.title = "second";
      }),
    ).toBe(false);
    finish();
    expect(await saving).toBe(true);
    expect(host._lovelace?.saveConfig).toHaveBeenCalledTimes(1);
    expect(host.saving).toBe(false);
  } finally {
    host.remove();
  }
});

it("accepts equivalent configurations with different mapping key order", () => {
  const host = adapter();
  host.config = { sections: [{ cards: [] }], type: "custom:column-sections" };
  expect(getSaveContext(host)).toBeDefined();
});
it("does not read dashboard configuration when forwarding hass", () => {
  const host = adapter();
  const el: NativeElement = document.createElement("div");
  const editor: NativeElement = document.createElement("div");
  Object.defineProperty(host, "_lovelace", {
    get: () => {
      throw Error("unexpected validation");
    },
  });
  const hass = { localize: () => "test" };
  setHass(el, host, "hui-view-header", hass);
  setHass(editor, host, "hui-section-edit-mode", hass);
  expect(el.hass).toBe(hass);
  expect(editor.hass).toBe(hass);
});
it("retains section content when native editing is unavailable", () => {
  const host = adapter();
  const section = document.createElement("div");
  const node = document.createElement("div");
  node.append(section);
  const wrapper = { node, section, index: 0, footer: false, editor: null };
  host.nativeFailures.set("hui-section-edit-mode", "unavailable");
  sectionEditor(wrapper, host, {}, true);
  expect(node.firstChild).toBe(section);
  expect(wrapper.editor).toBeNull();
});

it("does not publish an old save failure on a reused view", async () => {
  const host = adapter();
  document.body.append(host);
  try {
    let reject!: (reason: Error) => void;
    host._lovelace!.saveConfig = vi.fn(
      () =>
        new Promise<void>((_, fail) => {
          reject = fail;
        }),
    );
    const pending = updateView(host, (view) => {
      view.title = "old";
    });
    host._path = ["views", 1];
    host.notice.textContent = "Current view status";
    reject(Error("old failure"));
    expect(await pending).toBe(false);
    expect(host.notice.textContent).toBe("Current view status");
    expect(host.saving).toBe(false);
  } finally {
    host.remove();
  }
});

it("observes new hass updates without repeating the previous handle callback", async () => {
  const host = adapter();
  const el: NativeElement = document.createElement("div");
  document.body.append(host, el);
  try {
    const callback = vi.fn();
    el.updateComplete = Promise.resolve();
    watchUpdate(el, host, "hui-section-edit-mode", callback);
    await el.updateComplete;
    expect(callback).toHaveBeenCalledTimes(1);
    el.updateComplete = Promise.resolve();
    setHass(el, host, "hui-section-edit-mode", {});
    await el.updateComplete;
    expect(callback).toHaveBeenCalledTimes(1);
  } finally {
    host.remove();
    el.remove();
  }
});

it.each(["urlPath", "saveConfig"] as const)(
  "captures the original dashboard identity when %s changes in place",
  (key) => {
    const host = adapter();
    document.body.append(host);
    try {
      const target = captureSaveContext(host)!;
      expect(currentTarget(host, target)).toBe(true);
      if (key === "urlPath") host._lovelace!.urlPath = "other";
      else host._lovelace!.saveConfig = vi.fn();
      expect(currentTarget(host, target)).toBe(false);
    } finally {
      host.remove();
    }
  },
);

it.each([null, {}, "invalid", [null]])("rejects malformed sections: %j", (sections) => {
  const host = adapter();
  const view = { type: "custom:column-sections", sections };
  Object.assign(host, { config: view, _sections: [] });
  host._lovelace!.config = { views: [view] };
  expect(getSaveContext(host)).toBeUndefined();
});
