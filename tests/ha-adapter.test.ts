// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { sectionState, sectionAppendFromDialog, updateView } from "../src/ha-adapter";
import type { SaveHost } from "../src/ha-types";
it("waits for native sections and rejects duplicates", () => {
  const a = document.createElement("div"),
    b = document.createElement("div");
  const host = {
    config: { sections: [{}, {}] },
    _sections: [a],
    sectionsReceived: true,
    sectionWaitExpired: false,
  };
  expect(sectionState(host).state).toBe("loading");
  host._sections = [a, a];
  host.sectionWaitExpired = true;
  expect(sectionState(host).state).toBe("incompatible");
  host._sections = [a, b];
  expect(sectionState(host).state).toBe("ready");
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
      _edit: false,
      saving: false,
      notice: { textContent: "" },
      _lovelace: { saveConfig, config: {} },
      _path: [],
      _sections: [],
      sectionsReceived: false,
      sectionWaitExpired: false,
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
    _edit: true,
    saving: false,
    notice: { textContent: "" },
    _lovelace: { saveConfig, config },
    _path: ["views", 0],
    config: config.views[0],
    _sections: [],
    sectionsReceived: true,
    sectionWaitExpired: false,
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
    _edit: true,
    saving: false,
    notice: { textContent: "" },
    _lovelace: { saveConfig, config },
    _path: ["views", 1],
    config: config.views[0],
    _sections: [],
    sectionsReceived: true,
    sectionWaitExpired: false,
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
