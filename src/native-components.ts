import { errorMessage } from "./dom";

const contracts: Record<string, string[]> = {
  "hui-view-header": ["hass", "lovelace", "path", "config", "badges"],
  "hui-view-footer": ["hass", "lovelace", "path", "config"],
  "hui-section-edit-mode": ["hass", "lovelace", "path", "isStrategy"],
  "ha-sortable": [
    "disabled",
    "group",
    "draggableSelector",
    "handleSelector",
    "rollback",
    "options",
  ],
};
export const nativeTags = Object.keys(contracts);
const checks = new Map<string, { ctor: CustomElementConstructor; result: Capability }>(),
  failures = new Map<string, string>();
let nativeLoad: Promise<boolean> | null = null,
  loadError = "",
  attempts = 0;
export interface Capability {
  state: "ready" | "missing" | "incompatible";
  detail: string;
}
export function status(tag: string): Capability {
  const ctor = customElements.get(tag);
  if (!ctor) return { state: "missing", detail: "Not registered" };
  if (failures.has(tag)) return { state: "incompatible", detail: failures.get(tag)! };
  if (checks.get(tag)?.ctor === ctor) return checks.get(tag)!.result;
  let result: Capability;
  try {
    const el = document.createElement(tag),
      missing = contracts[tag].filter((p) => !(p in el));
    result = missing.length
      ? { state: "incompatible", detail: "Missing " + missing.join(", ") }
      : { state: "ready", detail: "Interface available" };
  } catch (e) {
    result = { state: "incompatible", detail: errorMessage(e) };
  }
  checks.set(tag, { ctor, result });
  return result;
}
export const available = (tag: string) => status(tag).state === "ready";
const nativeReady = () => nativeTags.every(available);
const registered = () =>
  !!customElements.get("hui-sections-view") && nativeTags.every((tag) => !!customElements.get(tag));
export function reportFailure(tag: string, error: unknown) {
  const detail = errorMessage(error);
  if (!failures.has(tag)) console.warn("Column Sections: " + tag, detail);
  failures.set(tag, detail);
}
export function withTimeout<T>(
  promise: PromiseLike<T> | T,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(message)), ms);
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
export function loadNativeSections(): Promise<boolean> {
  if (registered()) return Promise.resolve(true);
  if (nativeLoad) return nativeLoad;
  attempts++;
  loadError = "";
  const run = (async () => {
    await withTimeout(
      customElements.whenDefined("hui-view"),
      3000,
      "Native view host did not register",
    );
    if (!registered()) {
      const loader = document.createElement("hui-view") as HTMLElement & {
        _createLayoutElement?: (config: object) => unknown;
      };
      if (typeof loader._createLayoutElement !== "function")
        throw Error("Native view factory unavailable");
      loader._createLayoutElement({ type: "sections", sections: [], cards: [], badges: [] });
      await withTimeout(
        Promise.all(
          ["hui-sections-view", ...nativeTags].map((tag) => customElements.whenDefined(tag)),
        ),
        7000,
        "Native component registration timed out",
      );
    }
    return registered();
  })();
  nativeLoad = run
    .catch((e) => {
      loadError = errorMessage(e);
      console.warn("Column Sections: " + loadError);
      return false;
    })
    .finally(() => {
      nativeLoad = null;
    });
  return nativeLoad;
}
export function loaderStatus() {
  return {
    state: nativeReady()
      ? "ready"
      : nativeLoad
        ? "loading"
        : registered()
          ? "incompatible"
          : loadError
            ? "failed"
            : "missing",
    detail: nativeReady()
      ? "Native components registered"
      : loadError || "Component registration " + (nativeLoad ? "in progress" : "incomplete"),
    attempts,
  };
}
export function resetNativeChecks() {
  if (nativeLoad) return false;
  checks.clear();
  failures.clear();
  loadError = "";
  return true;
}
