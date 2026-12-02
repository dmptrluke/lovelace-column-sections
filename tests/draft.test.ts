import { describe, it, expect } from "vitest";
import {
  createDraft,
  changeColumnCount,
  removeColumn,
  moveInColumns,
  validateDraft,
  applyDraft,
  resolveLayout,
  appendPlacedSection,
} from "../src/layout";
import { profiles } from "../src/types";
import type { Draft, ViewConfig } from "../src/types";
import { sample } from "./fixtures";

const view = (): ViewConfig => ({ max_columns: 3, sections: sample(), column_layout: {} });

describe("draft layout", () => {
  it("resolves all profiles", () => {
    expect(createDraft(view())).toEqual({
      desktop: [[0, 1], [2], [3]],
      tablet: [
        [0, 1],
        [2, 3],
      ],
      mobile: [[0, 1, 2, 3]],
    });
  });

  it("shrinks and expands without losing or reordering sections", () => {
    const original = [[0, 1], [2], [3]];
    expect(changeColumnCount(original, "desktop", 1)).toEqual([[0, 1, 2, 3]]);
    expect(changeColumnCount(original, "desktop", 2)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(changeColumnCount(original, "desktop", 4)).toEqual([[0, 1], [2], [3], []]);
    expect(original).toEqual([[0, 1], [2], [3]]);
  });

  it.each([
    [0, [[0, 1, 2], [3]]],
    [1, [[0, 1, 2], [3]]],
    [
      2,
      [
        [0, 1],
        [2, 3],
      ],
    ],
  ] as const)("removes column %i while preserving reading order", (index, expected) => {
    expect(removeColumn([[0, 1], [2], [3]], index)).toEqual(expected);
  });

  it("enforces profile-specific count limits", () => {
    const lanes = [[0, 1], [2]];
    for (const count of [0, -1, NaN, Infinity, 1.5, 5])
      expect(changeColumnCount(lanes, "desktop", count)).toBe(lanes);
    expect(changeColumnCount(lanes, "tablet", 3)).toBe(lanes);
    expect(changeColumnCount([[0]], "mobile", 2)).toEqual([[0]]);
    expect(removeColumn(lanes, 0.5)).toBe(lanes);
    expect(removeColumn([[0]], 0)).toEqual([[0]]);
  });

  it.each([
    { mobile: [[0, 0, 2, 3]] },
    { mobile: [[0, 1, 2, 3, 4]] },
    { mobile: [[0, 1, 2]] },
    { mobile: [[0, 1, 2, 99]] },
    { mobile: [[0, 1, 2, 3], []] },
    { mobile: [] },
  ])("rejects invalid profile arrangements: $mobile", ({ mobile }) => {
    const config = view();
    const draft: Draft = { ...createDraft(config), mobile };
    const before = structuredClone(config);
    expect(validateDraft(config.sections!, draft)).toBe(false);
    expect(() => applyDraft(config, draft)).toThrow("Invalid column arrangement");
    expect(config).toEqual(before);
  });

  it("round-trips independent arrangements and retains additional configuration", () => {
    const config = view();
    config.column_layout = {
      section_gap: 18,
      custom: "view",
      profiles: { desktop: { custom: "profile" } },
    };
    config.sections![0].column_layout!.custom = "section";
    const footer = structuredClone(config.sections![4]);
    const draft = createDraft(config);
    draft.desktop = changeColumnCount(draft.desktop, "desktop", 2);
    expect(moveInColumns(draft.desktop, { from: 1, col: 1, slot: 1 })).toBe(true);
    expect(draft.desktop).toEqual([[0], [2, 1, 3]]);
    expect(validateDraft(config.sections!, draft)).toBe(true);
    expect(applyDraft(config, draft)).toBe(true);
    expect(createDraft(config)).toEqual(draft);
    expect(config.column_layout).toMatchObject({
      section_gap: 18,
      custom: "view",
      profiles: { desktop: { columns: 2, custom: "profile" } },
    });
    expect(config.sections![0].column_layout?.custom).toBe("section");
    expect(config.sections![4]).toEqual(footer);
  });

  it("accepts an empty arrangement for a footer-only view", () => {
    const config: ViewConfig = { sections: [{ column_layout: { region: "footer" } }] };
    expect(validateDraft(config.sections!, createDraft(config))).toBe(true);
  });
});

describe("adding sections", () => {
  it("appends a section in the selected column and in the first column of other profiles", () => {
    const config = view();
    const added = {
      type: "grid",
      cards: [{ type: "heading", heading: "Test" }],
      column_layout: { desktop: 1, region: "footer", custom: "keep" },
    };
    const original = structuredClone(added);
    expect(appendPlacedSection(config, added, "desktop", 1)).toBe(true);
    expect(config.sections![5]).toMatchObject({
      cards: [{ heading: "Test" }],
      column_layout: {
        desktop: 2,
        desktop_order: 1,
        tablet: 1,
        tablet_order: 2,
        mobile: 1,
        mobile_order: 4,
        custom: "keep",
      },
    });
    expect(config.sections![5].column_layout).not.toHaveProperty("region");
    expect(resolveLayout(config, "desktop")).toEqual({
      columns: [[0, 1], [2, 5], [3]],
      footer: [4],
    });
    expect(added).toEqual(original);
    expect(
      appendPlacedSection(
        config,
        { strategy: { type: "entities", entities: ["sensor.test"] } },
        "tablet",
        1,
      ),
    ).toBe(true);
    expect(config.sections![6].strategy).toEqual({ type: "entities", entities: ["sensor.test"] });
  });

  it("preserves implicit and explicit assignments with interleaved footers", () => {
    const config: ViewConfig = {
      sections: [
        { title: "A", cards: [] },
        { title: "Footer A", column_layout: { region: "footer" } },
        { title: "B", cards: [] },
        { title: "C", cards: [], column_layout: { tablet: 2, desktop_order: -2 } },
        { title: "Footer B", column_layout: { region: "footer", desktop_order: 0 } },
        { title: "D", cards: [] },
      ],
    };
    const before = structuredClone(config);
    const layouts = Object.fromEntries(
      profiles.map((profile) => [profile, resolveLayout(config, profile)]),
    );
    expect(appendPlacedSection(config, { cards: [], title: "New" }, "desktop", 2)).toBe(true);
    for (const profile of profiles) {
      const expected = layouts[profile];
      expected.columns[profile === "desktop" ? 2 : 0].push(6);
      expect(resolveLayout(config, profile)).toEqual(expected);
    }
    expect(config.sections!.slice(0, 6).map((section) => section.title)).toEqual(
      before.sections!.map((section) => section.title),
    );
    expect(config.sections![1]).toEqual(before.sections![1]);
    expect(config.sections![4]).toEqual(before.sections![4]);
    expect(config.sections![3].column_layout?.desktop).toBeUndefined();
    expect(config.sections![3].column_layout?.desktop_order).toBe(-2);
    expect(config.sections![3].column_layout?.tablet).toBe(2);
  });

  it("rejects invalid destinations without modifying config", () => {
    const config = view();
    const before = structuredClone(config);
    expect(() => appendPlacedSection(config, { cards: [] }, "tablet", 2)).toThrow(/Destination/);
    expect(() => appendPlacedSection(config, {}, "desktop", 0)).toThrow(/Invalid new section/);
    expect(config).toEqual(before);
  });
});

it("uses empty profiles when sections are omitted and saves column counts", () => {
  const config: ViewConfig = { type: "custom:column-sections" };
  const draft = createDraft(config);
  expect(draft.desktop).toEqual([[], [], []]);
  draft.desktop = changeColumnCount(draft.desktop, "desktop", 4);
  expect(applyDraft(config, draft)).toBe(true);
  expect(createDraft(config)).toEqual(draft);
  expect(config).not.toHaveProperty("sections");
});

it("adds the first section to a view without a sections array", () => {
  const config: ViewConfig = { type: "custom:column-sections" };
  expect(appendPlacedSection(config, { cards: [] }, "desktop", 2)).toBe(true);
  expect(resolveLayout(config, "desktop")).toEqual({ columns: [[], [], [0]], footer: [] });
});

it("preserves native width metadata while assigning a section to one column", () => {
  const config: ViewConfig = { sections: [] };
  const section = { cards: [], column_span: 2 };
  expect(appendPlacedSection(config, section, "desktop", 1)).toBe(true);
  expect(config.sections?.[0]?.column_span).toBe(2);
  expect(resolveLayout(config, "desktop").columns).toEqual([[], [0], []]);
});
