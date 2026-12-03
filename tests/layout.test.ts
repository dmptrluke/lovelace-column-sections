import { describe, it, expect } from "vitest";
import {
  activeProfile,
  profileCount,
  resolveLayout,
  moveSection,
  moveInColumns,
  validatedSlot,
} from "../src/layout";
import { sample } from "./fixtures";
import type { ViewConfig } from "../src/types";

const view = (): ViewConfig => ({ sections: sample() });
describe("resolved layouts", () => {
  it.each([
    ["desktop", [[0, 1], [2], [3]]],
    [
      "tablet",
      [
        [0, 1],
        [2, 3],
      ],
    ],
    ["mobile", [[0, 1, 2, 3]]],
  ] as const)("resolves %s independently", (profile, columns) => {
    expect(resolveLayout(view(), profile)).toEqual({ columns, footer: [4] });
  });

  it("uses section position for missing or out-of-range columns and stable order for ties", () => {
    const config: ViewConfig = {
      sections: [
        { column_layout: { desktop: 3, desktop_order: 2 } },
        { column_layout: { desktop: 99, desktop_order: 0 } },
        { column_layout: { desktop: 3, desktop_order: 2 } },
        { column_layout: { desktop_order: -1 } },
      ],
    };
    expect(resolveLayout(config, "desktop")).toEqual({ columns: [[3], [1], [0, 2]], footer: [] });
  });

  it("keeps footer ordering independent of column assignment", () => {
    const config: ViewConfig = {
      sections: [
        { column_layout: { region: "footer", desktop_order: 3 } },
        {},
        { column_layout: { region: "footer", desktop_order: 0 } },
        {},
      ],
    };
    expect(resolveLayout(config, "desktop")).toEqual({ columns: [[3], [1], []], footer: [2, 0] });
  });

  it("resolves an empty view with the configured column count", () => {
    expect(resolveLayout({ sections: [] }, "desktop")).toEqual({
      columns: [[], [], []],
      footer: [],
    });
  });

  it("distinguishes responsive profiles from column count", () => {
    const config = view();
    config.column_layout = { profiles: { desktop: { columns: 2 }, tablet: { columns: 1 } } };
    expect(profileCount(config, "desktop")).toBe(2);
    expect(profileCount(config, "tablet")).toBe(1);
    expect(activeProfile(config, 3)).toBe("desktop");
    expect(activeProfile(config, 2)).toBe("tablet");
    expect(activeProfile(config, 1)).toBe("mobile");
    expect(resolveLayout(config, "desktop").columns).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("falls back to tablet when four desktop columns cannot fit", () => {
    const config = view();
    config.column_layout = { profiles: { desktop: { columns: 4 } } };
    expect(activeProfile(config, 3)).toBe("tablet");
    expect(activeProfile(config, 4)).toBe("desktop");
  });
});

describe("section moves", () => {
  it("moves within and between columns without changing other profiles", () => {
    const config = view();
    const before = structuredClone(config);
    const move = (from: number, col: number, slot: number) =>
      moveSection(config, "desktop", { from, col, slot });
    expect(move(0, 0, 1)).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[1, 0], [2], [3]]);
    expect(move(0, 1, 1)).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[1], [2, 0], [3]]);
    expect(move(2, 0, 0)).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[2, 1], [0], [3]]);
    expect(move(3, 1, 0)).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[2, 1], [3, 0], []]);
    expect(move(1, 2, 0)).toBe(true);
    expect(move(3, 1, 99)).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[2], [0, 3], [1]]);
    for (const profile of ["tablet", "mobile"] as const) {
      expect(resolveLayout(config, profile)).toEqual(resolveLayout(before, profile));
    }
    expect(config.sections![4]).toEqual(before.sections![4]);
  });

  it.each([
    { from: 4, col: 0, slot: 0 },
    { from: 0, col: 0, slot: 0 },
    { from: 0, col: -1, slot: 0 },
    { from: 0, col: 3, slot: 0 },
    { from: 0, col: 1, slot: 0.5 },
    { from: 99, col: 1, slot: 0 },
  ])("rejects a no-op or invalid move without mutating config: %j", (move) => {
    const config = view();
    const before = structuredClone(config);
    expect(moveSection(config, "desktop", move)).toBe(false);
    expect(config).toEqual(before);
  });

  it("writes explicit placement for the whole moved profile without reordering sections", () => {
    const config: ViewConfig = {
      sections: [
        { title: "A", column_layout: { custom: "keep", tablet: 2 } },
        { title: "Footer", column_layout: { region: "footer" } },
        { title: "B" },
        { title: "C" },
      ],
    };
    const before = structuredClone(config);
    expect(moveSection(config, "desktop", { from: 0, col: 1, slot: 0 })).toBe(true);
    expect(config.sections).toEqual([
      { title: "A", column_layout: { custom: "keep", tablet: 2, desktop: 2, desktop_order: 0 } },
      before.sections![1],
      { title: "B", column_layout: { desktop: 3, desktop_order: 0 } },
      { title: "C", column_layout: { desktop: 1, desktop_order: 0 } },
    ]);
    expect(resolveLayout(config, "tablet")).toEqual(resolveLayout(before, "tablet"));
    expect(resolveLayout(config, "mobile")).toEqual(resolveLayout(before, "mobile"));
  });

  it("moves only the requested profile when desktop has two columns", () => {
    const config = view();
    config.column_layout = { profiles: { desktop: { columns: 2 } } };
    const tablet = resolveLayout(config, "tablet");
    expect(moveSection(config, "desktop", { from: 3, col: 0, slot: 1 })).toBe(true);
    expect(resolveLayout(config, "desktop").columns).toEqual([[0, 3, 1], [2]]);
    expect(resolveLayout(config, "tablet")).toEqual(tablet);
  });

  it("interprets destination slots after removal and clamps them", () => {
    const columns = [[0, 1, 2], []];
    expect(moveInColumns(columns, { from: 2, col: 0, slot: 99 })).toBe(false);
    expect(moveInColumns(columns, { from: 0, col: 0, slot: 99 })).toBe(true);
    expect(columns).toEqual([[1, 2, 0], []]);
    expect(moveInColumns(columns, { from: 0, col: 0, slot: -1 })).toBe(true);
    expect(columns).toEqual([[0, 1, 2], []]);
    expect(moveInColumns(columns, { from: 1, col: 1, slot: 99 })).toBe(true);
    expect(columns).toEqual([[0, 2], [1]]);
  });
});

describe("native drop order", () => {
  it.each([
    { order: [1, 0], expected: [1], slot: 1 },
    { order: [0, 2], expected: [2], slot: 0 },
    { order: [2, 0], expected: [2], slot: 1 },
    { order: [0], expected: [], slot: 0 },
    { order: [0, 0, 2], expected: [2], slot: null },
    { order: [0], expected: [2], slot: null },
    { order: [3, 2, 0], expected: [2, 3], slot: null },
    { order: [2], expected: [2], slot: null },
  ])("validates $order against $expected", ({ order, expected, slot }) => {
    expect(validatedSlot(order, expected, 0)).toBe(slot);
  });
});
