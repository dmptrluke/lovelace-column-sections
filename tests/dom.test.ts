// @vitest-environment jsdom
import { it, expect } from "vitest";
import { place } from "../src/dom";

it("moves an existing element to its requested position", () => {
  const parent = document.createElement("div");
  const a = document.createElement("div"),
    b = document.createElement("div");
  parent.append(a, b);
  place(parent, b, 0);
  expect([...parent.children]).toEqual([b, a]);
  place(parent, b, 0);
  expect([...parent.children]).toEqual([b, a]);
});
