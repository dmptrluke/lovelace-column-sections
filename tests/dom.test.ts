import { it, expect } from "vitest";
import { sectionIndex } from "../src/layout";

it("accepts numeric section indices", () => {
  expect(sectionIndex(0)).toBe(0);
  expect(sectionIndex("2")).toBe(2);
});
it.each([null, undefined, "", " ", false, NaN, Infinity, -1, 1.5, {}])(
  "rejects invalid section indices: %s",
  (value) => {
    expect(sectionIndex(value)).toBeNull();
  },
);
