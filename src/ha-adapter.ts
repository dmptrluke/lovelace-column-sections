import {
  available as nativeAvailable,
  withTimeout,
  loadNativeSections,
  nativePickerAvailable,
  subscribeNative,
} from "./native-components";
import type { NativeTag } from "./native-components";
import { appendPlacedSection, profileCount } from "./layout";
import { errorMessage } from "./dom";
import type { Profile, SectionConfig, ViewConfig, ViewChange } from "./types";
import type {
  AdapterHost,
  SectionHost,
  SaveHost,
  SaveContext,
  NativeElement,
  SectionWrapper,
  HassContext,
  LovelaceContext,
  DashboardConfig,
  ConfigPath,
  CreateSectionDialog,
} from "./ha-types";
// Dashboard configuration consists of JSON values; mapping key order is immaterial.
function sameConfig(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => sameConfig(value, b[index]))
    );
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameConfig(a[key], b[key]))
  );
}

function sectionState(host: SectionHost): {
  state: "ready" | "loading" | "incompatible";
  detail: string;
} {
  const expected = host.config?.sections?.length ?? 0;
  const elements = host._sections;
  const received = elements.filter((section) => section instanceof HTMLElement).length;
  const pathsMatch = elements.every((section, index) => {
    if (!(section instanceof HTMLElement)) return false;
    const path = (section as NativeElement).path;
    return (
      !host._path || path === undefined || sameConfig(path, [...host._path, "sections", index])
    );
  });
  const detail =
    received +
    " of " +
    expected +
    " sections received" +
    (pathsMatch ? "" : " (section paths or elements do not match)");
  if (
    host.config &&
    expected === received &&
    elements.length === received &&
    new Set(elements).size === received &&
    pathsMatch &&
    (!expected || host.sectionsReceived)
  )
    return { state: "ready", detail };
  return { state: host.sectionWaitExpired ? "incompatible" : "loading", detail };
}

function getSaveContext(host: SaveHost): SaveContext | undefined {
  const path = host._path;
  const lovelace = host._lovelace;
  if (
    !host.config ||
    !isConfigPath(path) ||
    typeof lovelace?.saveConfig !== "function" ||
    !isRecord(lovelace.config) ||
    Array.isArray(lovelace.config)
  )
    return undefined;
  const view = readView(lovelace.config, path);
  if (!view || !sameConfig(view, host.config)) return undefined;
  return {
    path,
    view,
    config: lovelace.config,
    lovelace,
    save: lovelace.saveConfig.bind(lovelace),
  };
}
const canSave = (host: SaveHost) => !!getSaveContext(host);

const available = (host: AdapterHost, tag: NativeTag) =>
  !host.nativeFailures.has(tag) && nativeAvailable(tag);

function reportFailure(host: AdapterHost, tag: NativeTag, error: unknown) {
  if (host.nativeFailures.has(tag)) return;
  const detail = errorMessage(error);
  console.warn("Column Sections: " + tag, detail);
  host.nativeFailures.set(tag, detail);
  host.schedule();
}

function watchSections(host: AdapterHost) {
  clearTimeout(host.sectionTimer);
  host.sectionWaitExpired = false;
  if (host.isConnected && sectionState(host).state !== "ready") {
    host.sectionTimer = setTimeout(() => {
      if (!host.isConnected) return;
      host.sectionWaitExpired = true;
      host.schedule();
    }, 2500);
  }
}
function stopObserving(host: AdapterHost) {
  host.nativeSubscription?.();
  host.nativeSubscription = undefined;
  clearTimeout(host.sectionTimer);
}
const context = (el: NativeElement, host: AdapterHost, config: unknown) =>
  Object.assign(el, { hass: host._hass, lovelace: host._lovelace, path: host._path, config });
interface UpdateObservation {
  promise: PromiseLike<unknown>;
  onUpdate?: () => void;
  connection: number;
}
const watchedUpdates = new WeakMap<NativeElement, UpdateObservation>();

function watchUpdate(el: NativeElement, host: AdapterHost, tag: NativeTag, onUpdate?: () => void) {
  const promise = el.updateComplete;
  if (!promise) return;
  const current = watchedUpdates.get(el);
  if (current?.promise === promise && current.connection === host.connection) {
    if (onUpdate) current.onUpdate = onUpdate;
    return;
  }
  const observation: UpdateObservation = { promise, onUpdate, connection: host.connection };
  watchedUpdates.set(el, observation);
  const active = () =>
    el.isConnected &&
    host.isConnected &&
    host.connection === observation.connection &&
    watchedUpdates.get(el) === observation;
  void Promise.resolve(promise)
    .then(() => {
      if (active()) observation.onUpdate?.();
    })
    .catch((error) => {
      if (active()) {
        reportFailure(host, tag, error);
      }
    });
}
function chrome(
  tag: "hui-view-header" | "hui-view-footer",
  parent: HTMLElement,
  existing: NativeElement | null,
  host: AdapterHost,
  config: unknown,
): NativeElement | null {
  if (!available(host, tag) || !host._path || !host._lovelace || !host._hass) return null;
  let el = existing;
  try {
    el ||= document.createElement(tag);
    context(el, host, config);
    if (tag === "hui-view-header") el.badges = host._badges;
    if (!existing) parent.append(el);
    watchUpdate(el, host, tag);
    return el;
  } catch (e) {
    el?.remove();
    reportFailure(host, tag, e);
    return null;
  }
}
function bindHandle(w: SectionWrapper, host: AdapterHost, draggable: boolean) {
  const editor = w.editor;
  if (!editor) return;
  const apply = () => {
    if (w.editor !== editor) return;
    const handle =
      editor.shadowRoot?.querySelector<HTMLElement>(".handle") ||
      editor.querySelector<HTMLElement>(":scope > .handle");
    if (handle) {
      handle.hidden = w.footer || !draggable;
      handle.style.touchAction = "none";
    }
  };
  apply();
  watchUpdate(editor, host, "hui-section-edit-mode", apply);
}
function unwrapSection(w: SectionWrapper, host: AdapterHost) {
  if (!w.editor) return;
  watchedUpdates.delete(w.editor);
  host.place(w.node, w.section, 0);
  w.editor.remove();
  w.editor = null;
}
function sectionEditor(
  w: SectionWrapper,
  host: AdapterHost,
  config: SectionConfig,
  ready: boolean,
  draggable: boolean,
) {
  if (
    ready &&
    available(host, "hui-section-edit-mode") &&
    host._path &&
    host._hass &&
    host._lovelace
  ) {
    try {
      w.editor ??= document.createElement("hui-section-edit-mode");
      Object.assign(w.editor, {
        hass: host._hass,
        lovelace: host._lovelace,
        path: [...host._path, "sections", w.index],
        isStrategy: !!config.strategy,
      });
      if (w.editor.parentElement !== w.node) {
        w.node.append(w.editor);
        host.place(w.editor, w.section, 0);
      }
      bindHandle(w, host, draggable);
      return;
    } catch (error) {
      reportFailure(host, "hui-section-edit-mode", error);
    }
  }
  unwrapSection(w, host);
}
async function updateView(host: SaveHost, change: ViewChange): Promise<boolean> {
  const context = getSaveContext(host);
  if (
    !host.isConnected ||
    !host._edit ||
    host.saving ||
    !context ||
    sectionState(host).state !== "ready"
  ) {
    host.notice.textContent =
      "Layout save unavailable: dashboard context or section content is incomplete.";
    return false;
  }
  host.saving = true;
  try {
    const all = structuredClone(context.config);
    const view = readView(all, context.path);
    if (!view) throw Error("View changed");
    if (change(view) === false) return false;
    await context.save(all);
    host.notice.textContent = "";
    return true;
  } catch (error) {
    host.notice.textContent = "Layout save failed: " + errorMessage(error);
    return false;
  } finally {
    host.saving = false;
    host.schedule();
  }
}
function setHass(host: AdapterHost, hass: HassContext | undefined) {
  const update = (el: NativeElement | null, tag: NativeTag) => {
    if (!el) return;
    try {
      el.hass = hass;
      watchUpdate(el, host, tag);
    } catch (error) {
      reportFailure(host, tag, error);
    }
  };
  update(host.header, "hui-view-header");
  update(host.nativeFooter, "hui-view-footer");
  for (const wrapper of host._wrappers.values()) update(wrapper.editor, "hui-section-edit-mode");
}
function itemData(el: HTMLElement, index: number) {
  Object.assign(el, { sortableData: index });
}
function observeNative(host: AdapterHost) {
  host.nativeSubscription ??= subscribeNative(() => host.schedule());
  void loadNativeSections();
  watchSections(host);
}
function isConfigPath(value: unknown): value is ConfigPath {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((key) =>
      typeof key === "string" ? key.length > 0 : Number.isSafeInteger(key) && key >= 0,
    )
  );
}
function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === "object" && value !== null;
}
function isViewConfig(value: unknown): value is ViewConfig {
  return (
    isRecord(value) &&
    !Array.isArray(value) &&
    Array.isArray(value.sections) &&
    value.sections.every((section) => isRecord(section) && !Array.isArray(section)) &&
    (value.path === undefined || typeof value.path === "string")
  );
}
function readView(config: DashboardConfig, path: ConfigPath): ViewConfig | undefined {
  let value: unknown = config;
  for (const key of path) {
    if (!isRecord(value) || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return isViewConfig(value) ? value : undefined;
}
function sectionAppendFromDialog(
  base: DashboardConfig,
  proposed: DashboardConfig,
  path: ConfigPath,
): SectionConfig {
  const before = readView(base, path),
    after = readView(proposed, path);
  if (
    !Array.isArray(before?.sections) ||
    !Array.isArray(after?.sections) ||
    after.sections.length !== before.sections.length + 1
  )
    throw Error("Unexpected native section save");
  const proposedBase = structuredClone(proposed),
    originalView = readView(proposedBase, path);
  if (!originalView) throw Error("Unexpected native section save");
  originalView.sections.pop();
  if (!sameConfig(proposedBase, base))
    throw Error("Native dialog attempted changes outside the new section");
  return structuredClone(after.sections[after.sections.length - 1]);
}
interface CreationContext extends SaveContext {
  connection: number;
}

function captureCreationContext(host: AdapterHost): CreationContext | undefined {
  const context = getSaveContext(host);
  if (!context) return undefined;
  return {
    ...context,
    path: context.path.slice(),
    view: structuredClone(context.view),
    connection: host.connection,
  };
}

function currentCreationContext(host: AdapterHost, original: CreationContext): boolean {
  const current = getSaveContext(host);
  return (
    !!current &&
    host.isConnected &&
    host.connection === original.connection &&
    host._edit &&
    !host.saving &&
    current.lovelace.urlPath === original.lovelace.urlPath &&
    current.lovelace.saveConfig === original.lovelace.saveConfig &&
    sameConfig(current.path, original.path) &&
    sameConfig(current.view, original.view) &&
    sectionState(host).state === "ready"
  );
}

function createSectionLovelace(
  host: AdapterHost,
  profile: Profile,
  col: number,
  original = captureCreationContext(host),
): LovelaceContext {
  if (!original) throw Error("Dashboard context unavailable");
  const base = structuredClone(original.config);
  let used = false;
  return {
    ...original.lovelace,
    config: base,
    saveConfig: async (proposed: DashboardConfig) => {
      if (used) return;
      used = true;
      try {
        if (!currentCreationContext(host, original))
          throw Error(
            "Dashboard changed while Add section was open. Reopen the dialog and try again.",
          );
        const section = sectionAppendFromDialog(base, proposed, original.path);
        const ok = await updateView(host, (view) =>
          appendPlacedSection(view, section, profile, col),
        );
        if (!ok) throw Error(host.notice.textContent || "Section could not be saved");
      } catch (error) {
        // Native manual and strategy creation call saveConfig without awaiting it.
        host.notice.textContent = "Add section failed: " + errorMessage(error);
        original.lovelace.showToast?.({ message: host.notice.textContent, duration: 6000 });
        host.schedule();
      }
    },
  };
}
function isCreateSectionDialog(
  detail: unknown,
  bridge: LovelaceContext,
): detail is CreateSectionDialog {
  if (
    !isRecord(detail) ||
    detail.dialogTag !== "hui-dialog-create-section" ||
    typeof detail.dialogImport !== "function" ||
    !isRecord(detail.dialogParams)
  )
    return false;
  const params = detail.dialogParams;
  return params.lovelace === bridge && isConfigPath(params.containerPath);
}
async function openNativeSection(
  host: AdapterHost,
  profile: Profile,
  col: number,
): Promise<boolean> {
  const original = captureCreationContext(host);
  if (
    !original ||
    !currentCreationContext(host, original) ||
    !Number.isInteger(col) ||
    col < 0 ||
    col >= profileCount(original.view, profile)
  )
    return false;
  await loadNativeSections();
  if (!currentCreationContext(host, original)) return false;
  if (!customElements.get("hui-sections-view")) throw Error("Stock Sections view unavailable");
  const bridge = createSectionLovelace(host, profile, col, original);
  const stock: NativeElement = document.createElement("hui-sections-view");
  if (typeof stock._createSection !== "function")
    throw Error("Native Add section entry point unavailable");
  const captured: { detail?: unknown } = {};
  stock.lovelace = bridge;
  stock.path = original.path.slice();
  stock.hass = host._hass;
  stock.addEventListener(
    "show-dialog",
    (e) => {
      e.stopPropagation();
      if (e instanceof CustomEvent) captured.detail = e.detail;
    },
    { once: true },
  );
  stock._createSection();
  const detail = captured.detail;
  if (
    !isCreateSectionDialog(detail, bridge) ||
    !sameConfig(detail.dialogParams.containerPath, original.path)
  )
    throw Error("Native Add section dialog contract changed");
  await withTimeout(detail.dialogImport(), 7000, "Native Add section dialog loading timed out");
  if (!customElements.get(detail.dialogTag))
    throw Error("Native Add section dialog did not register");
  if (!currentCreationContext(host, original)) return false;
  host.dispatchEvent(new CustomEvent("show-dialog", { detail, bubbles: true, composed: true }));

  return true;
}
export {
  available,
  nativePickerAvailable,
  observeNative,
  stopObserving,
  watchSections,
  sectionState,
  canSave,
  getSaveContext,
  chrome,
  unwrapSection,
  sectionEditor,
  updateView,
  setHass,
  itemData,
  reportFailure,
  openNativeSection,
  sectionAppendFromDialog,
  createSectionLovelace,
  watchUpdate,
};
