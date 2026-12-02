import { describe, it, expect } from "vitest";
import { getPlan, ordered, moveSection, validatedSlot, breakpoint } from "../src/layout";
const check = (value: unknown, message: string) => expect(Boolean(value), message).toBe(true);
import { sample } from "./fixtures";
import type { SectionConfig, Profile } from "../src/types";
const example = sample();
const lane = (s: SectionConfig[], count: number, col: number) =>
  ordered(s, count)
    .filter((p) => !p.footer && p.col === col)
    .map((p) => p.i)
    .join();
describe("placement and moves", () => {
  it("responsive placement", () => {
    check(
      getPlan(example, 3)
        .map((x) => x.col)
        .join() === "0,0,1,2,1",
      "desktop",
    );
    check(
      getPlan(example, 2)
        .slice(0, 4)
        .map((x) => x.col)
        .join() === "0,0,1,1",
      "tablet",
    );
    check(
      getPlan(example, 1).every((x) => x.col === 0),
      "mobile",
    );
  });
  it("preserves order and footers across moves", () => {
    const t = sample();
    check(moveSection(t, 0, 0, 1, 3) && lane(t, 3, 0) === "1,0", "reorder down");
    check(lane(t, 2, 0) === "0,1" && lane(t, 1, 0) === "0,1,2,3", "other breakpoints unchanged");
    check(moveSection(t, 0, 1, 1, 3) && lane(t, 3, 1) === "2,0", "cross-column append");
    check(moveSection(t, 2, 0, 0, 3) && lane(t, 3, 0) === "2,1", "cross-column prepend");
    check(!moveSection(t, 4, 0, 0, 3), "footer protected");
    check(!moveSection(t, 2, 0, 0, 3), "no-op drop");
    check(moveSection(t, 3, 1, 0, 3) && lane(t, 3, 2) === "", "empty column");
    check(moveSection(t, 1, 2, 0, 3) && lane(t, 3, 2) === "1", "drop into empty column");
    check(moveSection(t, 3, 1, 99, 3) && lane(t, 3, 1) === "0,3", "clamp end slot");
  });
  it("validates native drop order", () => {
    function sortableDestination(
      sections: SectionConfig[],
      count: number,
      from: number,
      col: number,
      domOrder: number[],
      profile: Profile = breakpoint(count),
    ) {
      const expected = ordered(sections, count, profile)
        .filter((p) => !p.footer && p.col === col && p.i !== from)
        .map((p) => p.i);
      const slot = validatedSlot(domOrder, expected, from);
      if (slot === null || !sections[from] || sections[from].column_layout?.region === "footer")
        return null;
      return { col, slot };
    }
    const u = sample();
    check(
      JSON.stringify(sortableDestination(u, 3, 0, 0, [1, 0])) === '{"col":0,"slot":1}',
      "native same-column drop",
    );
    check(
      JSON.stringify(sortableDestination(u, 3, 0, 1, [0, 2])) === '{"col":1,"slot":0}',
      "native cross-column prepend",
    );
    check(
      JSON.stringify(sortableDestination(u, 3, 0, 1, [2, 0])) === '{"col":1,"slot":1}',
      "native cross-column append",
    );
    check(sortableDestination(u, 3, 0, 1, [0, 0, 2]) === null, "reject duplicate item");
    check(sortableDestination(u, 3, 0, 1, [0]) === null, "reject stale destination");
    check(sortableDestination(u, 3, 4, 1, [2, 4]) === null, "reject footer");
    check(
      moveSection(u, 3, 1, 1, 3) &&
        JSON.stringify(sortableDestination(u, 3, 0, 2, [0])) === '{"col":2,"slot":0}',
      "native empty-column drop",
    );
    check(sortableDestination(u, 3, 0, 1, [3, 2, 0]) === null, "reject unrelated reorder");
  });
});
