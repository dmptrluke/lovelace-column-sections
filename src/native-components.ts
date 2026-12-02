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
const checks = new Map<NativeTag, boolean>();
const subscribers = new Set<() => void>();
let watching = false;
let pending: Promise<boolean> | undefined;

export function available(tag: NativeTag): boolean {
  if (!customElements.get(tag)) return false;
  const cached = checks.get(tag);
  if (cached !== undefined) return cached;
  let ready = false;
  try {
    const element = document.createElement(tag);
    const missing = contracts[tag].filter((property) => !(property in element));
    ready = missing.length === 0;
    if (!ready) console.warn("Column Sections: " + tag + " missing " + missing.join(", "));
  } catch (error) {
    console.warn("Column Sections: " + tag, errorMessage(error));
  }
  checks.set(tag, ready);
  return ready;
}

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
      console.warn("Column Sections: " + errorMessage(error));
      return false;
    })
    .finally(() => {
      pending = undefined;
      notify();
    });
  return pending;
}

export const nativePickerAvailable = () =>
  typeof customElements.get("hui-sections-view")?.prototype._createSection === "function";
