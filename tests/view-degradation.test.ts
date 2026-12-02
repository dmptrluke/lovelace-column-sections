// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from "vitest";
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
  customElements.define("test-column-sections", Composition);
  // A registered component without the required interface must not own our layout list.
  customElements.define(
    "ha-sortable",
    class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" });
      }
    },
  );
  customElements.define("hui-sections-view", class extends HTMLElement {});
});
afterEach(() => document.body.replaceChildren());

function setup() {
  const host = document.createElement("test-column-sections") as Composition;
  const view: ViewConfig = {
    type: "custom:column-sections",
    sections: [{ cards: [] }, { cards: [] }],
  };
  host.setConfig(view);
  host.path = ["views", 0];
  host.hass = { localize: () => "Add section" };
  host.lovelace = { config: { views: [view] }, editMode: true, saveConfig: vi.fn() };
  const sections = [document.createElement("div"), document.createElement("div")];
  host.sections = sections;
  document.body.append(host);
  host.renderView();
  return { host, sections };
}

it("renders sections without native editors or substitute controls", () => {
  const { host, sections } = setup();
  expect(host.root.querySelectorAll(".section")).toHaveLength(2);
  for (const section of sections) expect(section.getRootNode()).toBe(host.root);
  expect(host.root.querySelector("hui-section-edit-mode")).toBeNull();
  expect(host.root.querySelector(".section-controls")).toBeNull();
  expect(host.root.querySelector("ha-sortable")).toBeNull();
  expect(host.root.querySelector(".compat-warning")?.textContent).toContain(
    "Native section editor unavailable",
  );
});

it("keeps the layout editor arrow controls outside an incompatible sortable", () => {
  const { host } = setup();
  // JSDOM does not implement the dialog presentation methods.
  const showModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const close = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  try {
    host.openLayout();
    const dialog = host.layoutDialog!;
    expect(dialog.querySelector("ha-sortable")).toBeNull();
    expect(dialog.querySelector(".layout-status")?.textContent).toContain("arrow controls");
    const before = structuredClone(host.layoutDraft);
    const button = [
      ...dialog.querySelectorAll<HTMLButtonElement>('button[aria-label="Move section down"]'),
    ].find((b) => !b.disabled);
    expect(button).toBeDefined();
    button!.click();
    expect(host.layoutDraft).not.toEqual(before);
    host.closeLayout(true);
  } finally {
    host.closeLayout(true);
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  }
});
