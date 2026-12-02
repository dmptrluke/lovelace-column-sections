import { describe, it, expect } from "vitest";
import {
  createDraft,
  changeColumnCount,
  removeColumn,
  draftMove,
  validateDraft,
  applyDraft,
  profileCount,
  activeProfile,
  moveSection,
  appendPlacedSection,
} from "../src/layout";
const check = (value: unknown, message: string) => expect(Boolean(value), message).toBe(true);
import { sample } from "./fixtures";
import type { ViewConfig } from "../src/types";
describe("draft layout", () => {
  it("edits responsive profiles without losing sections", () => {
    const draftConfig: ViewConfig = { max_columns: 3, sections: sample(), column_layout: {} };
    const draft = createDraft(draftConfig);
    check(JSON.stringify(draft.desktop) === "[[0,1],[2],[3]]", "existing desktop preserved");
    check(JSON.stringify(draft.tablet) === "[[0,1],[2,3]]", "existing tablet preserved");
    check(JSON.stringify(draft.mobile) === "[[0,1,2,3]]", "existing mobile preserved");
    check(
      JSON.stringify(changeColumnCount(draft.desktop, 1)) === "[[0,1,2,3]]",
      "shrink without data loss",
    );
    check(
      JSON.stringify(changeColumnCount(draft.desktop, 4)) === "[[0,1],[2],[3],[]]",
      "expand empty column",
    );
    check(
      JSON.stringify(removeColumn(draft.desktop, 0)) === "[[0,1,2],[3]]",
      "remove first column",
    );
    check(
      JSON.stringify(removeColumn(draft.desktop, 1)) === "[[0,1,2],[3]]",
      "remove middle column",
    );
    draft.desktop = changeColumnCount(draft.desktop, 2);
    check(
      draftMove(draft.desktop, 1, 1, 1) && JSON.stringify(draft.desktop) === "[[0],[2,1,3]]",
      "draft move",
    );
    check(validateDraft(draftConfig.sections, draft), "valid arrangement");
    check(
      !validateDraft(draftConfig.sections, { ...draft, mobile: [[0, 0, 2, 3]] }),
      "duplicate rejected",
    );
    check(
      !validateDraft(draftConfig.sections, { ...draft, mobile: [[0, 1, 2, 3, 4]] }),
      "footer rejected",
    );
    check(
      applyDraft(draftConfig, draft) && profileCount(draftConfig, "desktop") === 2,
      "save column count",
    );
    check(JSON.stringify(createDraft(draftConfig)) === JSON.stringify(draft), "round trip");
    check(
      activeProfile(draftConfig, 3) === "desktop" && activeProfile(draftConfig, 2) === "tablet",
      "profile independent of count",
    );
    check(
      moveSection(draftConfig.sections, 3, 0, 1, 2, "desktop") &&
        JSON.stringify(createDraft(draftConfig).tablet) === "[[0,1],[2,3]]",
      "two-column desktop move preserves tablet",
    );
    check(
      activeProfile(
        { ...draftConfig, column_layout: { profiles: { desktop: { columns: 4 } } } },
        3,
      ) === "tablet",
      "four columns fall back when too narrow",
    );
    check(draftConfig.sections[4].column_layout?.region === "footer", "footer unchanged");
  });
  it("adds sections while protecting footer placement", () => {
    const addConfig: ViewConfig = { max_columns: 3, sections: sample(), column_layout: {} };
    const added = {
      type: "grid",
      cards: [{ type: "heading", heading: "Test" }],
      column_layout: { desktop: 1, region: "footer", custom: "keep" },
    };
    check(appendPlacedSection(addConfig, added, "desktop", 1), "append native section");
    check(
      addConfig.sections[4].cards?.[0].heading === "Test" &&
        addConfig.sections[4].column_layout?.desktop === 2 &&
        addConfig.sections[4].column_layout?.desktop_order === 1,
      "new section destination",
    );
    check(
      addConfig.sections[4].column_layout?.mobile_order === 4 &&
        addConfig.sections[4].column_layout?.tablet_order === 2,
      "append in other profiles",
    );
    check(
      !addConfig.sections[4].column_layout?.region &&
        addConfig.sections[4].column_layout?.custom === "keep" &&
        addConfig.sections[5].column_layout?.region === "footer",
      "paste placement and footer protection",
    );
    check(added.column_layout.region === "footer", "source untouched");
    check(
      appendPlacedSection(
        addConfig,
        { strategy: { type: "entities", entities: ["sensor.test"] } },
        "tablet",
        1,
      ) && JSON.stringify(addConfig.sections[5].strategy?.entities) === '["sensor.test"]',
      "strategy preserved",
    );
    let invalidAdd = false;
    try {
      appendPlacedSection(addConfig, { type: "grid", column_span: 2, cards: [] }, "desktop", 0);
    } catch {
      invalidAdd = true;
    }
    check(invalidAdd && addConfig.sections.length === 7, "reject unsupported span");
  });
});

it("ignores invalid column operations", () => {
  const lanes = [[0, 1], [2]];
  for (const count of [0, -1, NaN, Infinity, 1.5, 5]) {
    expect(changeColumnCount(lanes, count)).toEqual(lanes);
  }
  expect(removeColumn(lanes, 0.5)).toEqual(lanes);
});
