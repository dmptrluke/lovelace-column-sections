// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import {
  available,
  loadNativeSections,
  nativePickerAvailable,
  subscribeNative,
} from "../src/native-components";

it("shares a load, observes late registration and unsubscribes disconnected views", async () => {
  const first = vi.fn(),
    second = vi.fn();
  const stop = subscribeNative(first);
  const stopSecond = subscribeNative(second);
  stop();
  const create = vi.fn(() => {
    customElements.define(
      "hui-sections-view",
      class extends HTMLElement {
        _createSection() {}
      },
    );
  });
  customElements.define(
    "hui-view",
    class extends HTMLElement {
      _createLayoutElement = create;
    },
  );
  const loading = loadNativeSections();
  expect(loadNativeSections()).toBe(loading);
  expect(await loading).toBe(true);
  expect(create).toHaveBeenCalledTimes(1);
  expect(nativePickerAvailable()).toBe(true);
  expect(available("hui-view-header")).toBe(false);
  customElements.define(
    "hui-view-header",
    class extends HTMLElement {
      hass = undefined;
      lovelace = undefined;
      path = undefined;
      config = undefined;
      badges = [];
    },
  );
  await Promise.resolve();
  expect(available("hui-view-header")).toBe(true);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalled();
  stopSecond();
});
