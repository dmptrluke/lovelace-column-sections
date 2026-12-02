import { errorMessage } from "./dom";

const contracts = {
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
} as const;
export type NativeTag = keyof typeof contracts;
export const nativeTags = Object.keys(contracts) as NativeTag[];
export interface Capability {
  state: "ready" | "missing" | "incompatible";
  detail: string;
}

const checks = new Map<NativeTag, Capability>();
const subscribers = new Set<() => void>();
let watching = false;
let pending: Promise<boolean> | undefined;
let loadError = "";

export function status(tag: NativeTag): Capability {
  if (!customElements.get(tag)) return { state: "missing", detail: "Not registered" };
  const cached = checks.get(tag);
  if (cached) return cached;
  let result: Capability;
  try {
    const element = document.createElement(tag);
    const missing = contracts[tag].filter((property) => !(property in element));
    result = missing.length
      ? { state: "incompatible", detail: "Missing " + missing.join(", ") }
      : { state: "ready", detail: "Interface available" };
  } catch (error) {
    result = { state: "incompatible", detail: errorMessage(error) };
  }
  checks.set(tag, result);
  return result;
}
export const available = (tag: NativeTag) => status(tag).state === "ready";

function notify() {
  for (const subscriber of subscribers) subscriber();
}

export function subscribeNative(callback: () => void): () => void {
  subscribers.add(callback);
  if (!watching) {
    watching = true;
    for (const tag of ["hui-sections-view", ...nativeTags]) {
      if (!customElements.get(tag)) void customElements.whenDefined(tag).then(notify);
    }
  }
  return () => {
    subscribers.delete(callback);
  };
}

export function withTimeout<T>(
  promise: PromiseLike<T> | T,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(message)), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function loadNativeSections(): Promise<boolean> {
  if (customElements.get("hui-sections-view")) return Promise.resolve(true);
  if (pending) return pending;
  loadError = "";
  pending = (async () => {
    await withTimeout(
      customElements.whenDefined("hui-view"),
      3000,
      "Native view host did not register",
    );
    if (!customElements.get("hui-sections-view")) {
      const loader = document.createElement("hui-view") as HTMLElement & {
        _createLayoutElement?: (config: object) => unknown;
      };
      if (typeof loader._createLayoutElement !== "function")
        throw Error("Native view factory unavailable");
      loader._createLayoutElement({ type: "sections", sections: [], cards: [], badges: [] });
      await withTimeout(
        customElements.whenDefined("hui-sections-view"),
        7000,
        "Sections view registration timed out",
      );
    }
    return true;
  })()
    .catch((error) => {
      loadError = errorMessage(error);
      console.warn("Column Sections: " + loadError);
      return false;
    })
    .finally(() => {
      pending = undefined;
      notify();
    });
  return pending;
}

export function loaderStatus() {
  if (customElements.get("hui-sections-view"))
    return { state: "ready", detail: "Sections view registered" };
  if (pending) return { state: "loading", detail: "Sections view registration in progress" };
  return {
    state: loadError ? "failed" : "missing",
    detail: loadError || "Sections view not registered",
  };
}

export function resetNativeChecks() {
  checks.clear();
  loadError = "";
}
