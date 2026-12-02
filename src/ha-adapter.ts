import {
  available as nativeAvailable,
  withTimeout,
  loadNativeSections,
  nativePickerAvailable,
  subscribeNative,
} from "./native-components";
import type { NativeTag } from "./native-components";
import { appendPlacedSection, profileCount } from "./layout";
import { errorMessage, place } from "./dom";
import type { Profile, SectionConfig, ViewConfig, ViewChange } from "./types";
import type {
  AdapterHost,
  NativeHost,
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

function sectionPathMatches(
  section: HTMLElement,
  path: ConfigPath | undefined,
  index: number,
): boolean {
  const actual = (section as NativeElement).path;
  return !path || actual === undefined || sameConfig(actual, [...path, "sections", index]);
}

function sectionState(host: SectionHost): { ready: boolean; detail: string } {
  const expected = host.config?.sections?.length ?? 0;
  const elements = host._sections;
  const received = elements.filter((section) => section instanceof HTMLElement).length;
  const pathsMatch = elements.every(
    (section, index) =>
      section instanceof HTMLElement && sectionPathMatches(section, host._path, index),
  );
  const ready =
    !!host.config &&
    expected === received &&
    elements.length === received &&
    new Set(elements).size === received &&
    pathsMatch;
  return {
    ready,
    detail:
      received +
      " of " +
      expected +
      " sections received" +
      (pathsMatch ? "" : " (section paths or elements do not match)"),
  };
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
    connection: host.connection,
    viewPath: view.path,
    dashboardPath: lovelace.urlPath,
    saveFunction: lovelace.saveConfig,
    path: path.slice(),
    view,
    config: lovelace.config,
    lovelace,
    save: lovelace.saveConfig.bind(lovelace),
  };
}
const canSave = (host: SaveHost) => !!getSaveContext(host);

function currentTarget(host: SaveHost, target: SaveContext): boolean {
  return (
    host.isConnected &&
    host.connection === target.connection &&
    host._lovelace?.urlPath === target.dashboardPath &&
    host._lovelace?.saveConfig === target.saveFunction &&
    sameConfig(host._path, target.path) &&
    host.config?.path === target.viewPath
  );
}

const available = (host: NativeHost, tag: NativeTag) =>
  !host.nativeFailures.has(tag) && nativeAvailable(tag);

function reportFailure(host: NativeHost, tag: NativeTag, error: unknown) {
  if (host.nativeFailures.has(tag)) return;
  const detail = errorMessage(error);
  console.warn("Column Sections: " + tag, detail);
  host.nativeFailures.set(tag, detail);
  host.schedule();
}

function stopObserving(host: AdapterHost) {
  host.nativeSubscription?.();
  host.nativeSubscription = undefined;
}
const context = (el: NativeElement, host: NativeHost, config: unknown) =>
  Object.assign(el, { hass: host._hass, lovelace: host._lovelace, path: host._path, config });
interface UpdateObservation {
  promise: PromiseLike<unknown>;
  onUpdate?: () => void;
  connection: number;
}
const watchedUpdates = new WeakMap<NativeElement, UpdateObservation>();

function watchUpdate(el: NativeElement, host: NativeHost, tag: NativeTag, onUpdate?: () => void) {
  const promise = el.updateComplete;
  if (!promise) return;
  const current = watchedUpdates.get(el);
  if (current?.promise === promise && current.connection === host.connection) {
    if (onUpdate) current.onUpdate = onUpdate;
    return;
  }
  const observation: UpdateObservation = {
    promise,
    onUpdate,
    connection: host.connection,
  };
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
  host: NativeHost,
  config: unknown,
  badges: HTMLElement[] = [],
): NativeElement | null {
  if (!available(host, tag) || !host._path || !host._lovelace || !host._hass) return null;
  let el = existing;
  try {
    el ||= document.createElement(tag);
    context(el, host, config);
    if (tag === "hui-view-header") el.badges = badges;
    if (el.parentElement !== parent) parent.append(el);
    watchUpdate(el, host, tag);
    return el;
  } catch (e) {
    el?.remove();
    reportFailure(host, tag, e);
    return null;
  }
}
function bindHandle(w: SectionWrapper, host: NativeHost, draggable: boolean) {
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
function unwrapSection(w: SectionWrapper) {
  if (!w.editor) return;
  watchedUpdates.delete(w.editor);
  place(w.node, w.section, 0);
  w.editor.remove();
  w.editor = null;
}
function sectionEditor(w: SectionWrapper, host: NativeHost, config: SectionConfig, ready: boolean) {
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
        place(w.editor, w.section, 0);
      }
      watchUpdate(w.editor, host, "hui-section-edit-mode");
      return;
    } catch (error) {
      reportFailure(host, "hui-section-edit-mode", error);
    }
  }
  unwrapSection(w);
}
async function updateView(host: SaveHost, change: ViewChange): Promise<boolean> {
  const context = getSaveContext(host);
  if (!host.isConnected || !host._edit || host.saving || !context || !sectionState(host).ready) {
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
    if (currentTarget(host, context)) host.notice.textContent = "";
    return true;
  } catch (error) {
    if (currentTarget(host, context))
      host.notice.textContent = "Layout save failed: " + errorMessage(error);
    return false;
  } finally {
    host.saving = false;
    host.schedule();
  }
}
function setHass(
  el: NativeElement | null,
  host: NativeHost,
  tag: NativeTag,
  hass: HassContext | undefined,
) {
  if (!el) return;
  try {
    el.hass = hass;
    watchUpdate(el, host, tag);
  } catch (error) {
    reportFailure(host, tag, error);
  }
}
function observeNative(host: AdapterHost) {
  host.nativeSubscription ??= subscribeNative(() => host.schedule());
  void loadNativeSections();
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
    (value.sections === undefined ||
      (Array.isArray(value.sections) &&
        value.sections.every((section) => isRecord(section) && !Array.isArray(section)))) &&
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
  if (!originalView?.sections) throw Error("Unexpected native section save");
  originalView.sections.pop();
  if (!sameConfig(proposedBase, base))
    throw Error("Native dialog attempted changes outside the new section");
  return structuredClone(after.sections[after.sections.length - 1]);
}
function captureSaveContext(host: SaveHost): SaveContext | undefined {
  const context = getSaveContext(host);
  if (!context) return undefined;
  return {
    ...context,
    view: structuredClone(context.view),
  };
}

function currentCreationContext(host: AdapterHost, original: SaveContext): boolean {
  const current = getSaveContext(host);
  return (
    !!current &&
    currentTarget(host, original) &&
    host._edit &&
    !host.saving &&
    sameConfig(current.view, original.view) &&
    sectionState(host).ready
  );
}

function createSectionLovelace(
  host: AdapterHost,
  profile: Profile,
  col: number,
  original = captureSaveContext(host),
): LovelaceContext {
  if (!original) throw Error("Dashboard context unavailable");
  const base = structuredClone(original.config);
  const view = readView(base, original.path);
  if (!view) throw Error("Dashboard context unavailable");
  view.sections ??= [];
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
        const message = "Add section failed: " + errorMessage(error);
        if (currentTarget(host, original)) {
          host.notice.textContent = message;
          host.schedule();
        }
        original.lovelace.showToast?.({ message, duration: 6000 });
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
  const original = captureSaveContext(host);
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
      captured.detail = (e as Event & { detail?: unknown }).detail;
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
  sectionPathMatches,
  sectionState,
  canSave,
  getSaveContext,
  captureSaveContext,
  sameConfig,
  currentTarget,
  chrome,
  unwrapSection,
  sectionEditor,
  bindHandle,
  updateView,
  setHass,
  reportFailure,
  openNativeSection,
  sectionAppendFromDialog,
  createSectionLovelace,
  watchUpdate,
};
