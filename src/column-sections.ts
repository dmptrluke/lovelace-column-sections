import * as HA from "./ha-adapter";
import * as editor from "./layout-editor";
import { ConnectedSort, identify } from "./connected-sort";
import type { SortState } from "./connected-sort";
import type { NativeTag } from "./native-components";
import type { Draft, Profile, ResolvedLayout, SectionMove, ViewConfig, ViewChange } from "./types";
import type {
  AdapterHost,
  ConfigPath,
  HassContext,
  LovelaceContext,
  NativeElement,
  SectionWrapper,
} from "./ha-types";
import { requiredElement, errorMessage, place } from "./dom";
import { activeProfile, profileCount, resolveLayout, moveSection, moveInColumns } from "./layout";
import { viewTemplate } from "./styles";
let sortableSequence = 0;
interface MainSortState extends SortState {
  profile: Profile;
  snapshot: string;
}
interface DraftSortState extends SortState {
  profile: Profile;
}
interface ColumnElement extends HTMLDivElement {
  index: number;
  lane: HTMLDivElement;
  add: HTMLButtonElement | null;
}
export class Composition extends HTMLElement implements AdapterHost {
  config!: ViewConfig;
  _sections: unknown[] = [];
  _badges: HTMLElement[] = [];
  _wrappers = new Map<HTMLElement, SectionWrapper>();
  _cols: ColumnElement[] = [];
  _edit = false;
  private _pending = false;
  readonly root: ShadowRoot;
  readonly page: HTMLElement;
  readonly grid: HTMLDivElement;
  readonly footer: HTMLDivElement;
  readonly notice: HTMLDivElement;
  readonly ro: ResizeObserver;
  private readonly sectionObserver: MutationObserver;
  private renderedProfile?: Profile;
  private observedWidth?: number;
  readonly sortGroup = "column-sections-" + ++sortableSequence;
  readonly mainSort: ConnectedSort<MainSortState>;
  readonly draftSort: ConnectedSort<DraftSortState>;
  _hass: HassContext | undefined;
  _lovelace: LovelaceContext | undefined;
  _path: ConfigPath | undefined;
  header: NativeElement | null = null;
  nativeFooter: NativeElement | null = null;
  toolbar: HTMLDivElement | null = null;
  nativeSubscription: (() => void) | undefined;
  nativeFailures = new Map<NativeTag, string>();
  connection = 0;
  nativeCreateError = "";
  saving = false;
  creatingSection = false;
  layoutDraft: Draft | null = null;
  layoutProfile: Profile = "desktop";
  layoutDialog: HTMLDialogElement | null = null;
  layoutSaving = false;
  layoutSnapshot = "";
  layoutOriginal = "";

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.mainSort = new ConnectedSort<MainSortState>({
      group: this.sortGroup,
      available: () => HA.available(this, "ha-sortable"),
      onFailure: (error) => HA.reportFailure(this, "ha-sortable", error),
      itemSelector: ".section",
      handleSelector: ".handle",
      snapshot: () => {
        if (
          !this.config ||
          !this._edit ||
          this.saving ||
          this.creatingSection ||
          this.layoutDraft ||
          !HA.canSave(this) ||
          !HA.sectionState(this).ready
        )
          return null;
        const profile = this.profile();
        const { columns } = resolveLayout(this.config, profile);
        return {
          profile,
          snapshot: JSON.stringify(this.config.sections),
          lanes: columns,
        };
      },
      valid: (s) =>
        this.isConnected &&
        this._edit &&
        !this.saving &&
        !this.layoutDraft &&
        HA.canSave(this) &&
        this.count() === s.lanes.length &&
        this.profile() === s.profile &&
        JSON.stringify(this.config.sections) === s.snapshot,
      onStart: () => this.setAttribute("sorting", ""),
      onEnd: (move, state, invalid) => {
        this.removeAttribute("sorting");
        if (!this.isConnected) return;
        if (move && state) void this.commitMove(move, state);
        else {
          if (invalid)
            this.notice.textContent =
              "Section move cancelled: layout changed or drop could not be verified.";
          this.schedule();
        }
      },
    });
    this.draftSort = new ConnectedSort<DraftSortState>({
      group: this.sortGroup + "-layout",
      available: () => HA.available(this, "ha-sortable"),
      onFailure: (error) => HA.reportFailure(this, "ha-sortable", error),
      itemSelector: ".layout-item",
      handleSelector: ".layout-handle",
      snapshot: () =>
        this.layoutDraft && !this.layoutSaving && this._edit
          ? {
              profile: this.layoutProfile,
              lanes: this.layoutDraft[this.layoutProfile].map((l) => l.slice()),
            }
          : null,
      valid: (s) =>
        this.isConnected &&
        this._edit &&
        !!this.layoutDraft &&
        !this.layoutSaving &&
        s.profile === this.layoutProfile &&
        JSON.stringify(s.lanes) === JSON.stringify(this.layoutDraft[s.profile]),
      onEnd: (move, state) => {
        if (!this.layoutDraft) return;
        if (!this._edit) {
          this.closeLayout(true);
          return;
        }
        if (move && state) moveInColumns(this.layoutDraft[state.profile], move);
        this.renderLayout();
      },
    });
    this.root.innerHTML = viewTemplate;
    this.page = requiredElement<HTMLElement>(this.root, ".wrapper");
    this.grid = requiredElement<HTMLDivElement>(this.root, ".columns");
    this.footer = requiredElement<HTMLDivElement>(this.root, ".footer");
    this.notice = requiredElement<HTMLDivElement>(this.root, ".notice");
    this.ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width === undefined || width === this.observedWidth) return;
      this.observedWidth = width;
      if (this.config && this.profile() !== this.renderedProfile) this.schedule();
    });
    this.sectionObserver = new MutationObserver(() => {
      if (this.adoptReplacements()) this.schedule();
    });
  }
  get drag() {
    return this.mainSort.active;
  }
  get layoutDrag() {
    return this.draftSort.active;
  }
  connectedCallback() {
    this.connection++;
    this.observedWidth = undefined;
    this.ro.observe(this);
    this.schedule();
    HA.observeNative(this);
  }
  disconnectedCallback() {
    this.closeLayout(true);
    HA.stopObserving(this);
    this.removeAttribute("sorting");
    this.ro.disconnect();
    this.sectionObserver.disconnect();
    this.adoptReplacements();
    this.unmountEditor();
  }
  setConfig(c: ViewConfig) {
    this.mainSort.invalidate();
    this.draftSort.invalidate();
    this.config = c;
    this.schedule();
  }
  set sections(s: unknown) {
    const next: unknown[] = Array.isArray(s) ? s : [];
    if (next.length !== this._sections.length || next.some((el, i) => el !== this._sections[i]))
      this.mainSort.invalidate();
    this._sections = next.slice();
    this.schedule();
  }
  get sections(): unknown[] {
    return this._sections;
  }
  set badges(b: HTMLElement[] | null | undefined) {
    this._badges = b || [];
    this.schedule();
  }
  set hass(h: HassContext | undefined) {
    const changedAvailability = !!this._hass !== !!h;
    this._hass = h;
    if (changedAvailability) this.schedule();
    if (!h) return;
    HA.setHass(this.header, this, "hui-view-header", h);
    HA.setHass(this.nativeFooter, this, "hui-view-footer", h);
    for (const wrapper of this._wrappers.values())
      HA.setHass(wrapper.editor, this, "hui-section-edit-mode", h);
  }
  get hass() {
    return this._hass;
  }
  set lovelace(v: LovelaceContext | undefined) {
    if (this._lovelace?.urlPath !== v?.urlPath || this._lovelace?.saveConfig !== v?.saveConfig) {
      this.mainSort.invalidate();
      this.draftSort.invalidate();
    }
    this._lovelace = v;
    this._edit = !!v?.editMode;
    if (!this._edit) {
      this.closeLayout(true);
      this.mainSort.clear();
    }
    this.schedule();
  }
  get lovelace() {
    return this._lovelace;
  }
  set path(p: ConfigPath | undefined) {
    if (JSON.stringify(p) !== JSON.stringify(this._path)) {
      this.mainSort.invalidate();
      this.draftSort.invalidate();
    }
    this._path = p;
    this.schedule();
  }
  get path() {
    return this._path;
  }
  schedule() {
    if (this._pending) return;
    this._pending = true;
    queueMicrotask(() => {
      this._pending = false;
      if (this.isConnected && this.config && !this.drag) this.renderView();
    });
  }
  capacity() {
    const pixels = (value: string, fallback: number) => {
      const parsed = parseFloat(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const style = getComputedStyle(this);
    const wrapper = getComputedStyle(this.page);
    const gap = Math.max(
      0,
      pixels(
        getComputedStyle(this.grid).columnGap,
        pixels(style.getPropertyValue("--column-gap"), 32),
      ),
    );
    const min = Math.max(1, pixels(style.getPropertyValue("--column-min-width"), 320));
    const padding = pixels(wrapper.paddingLeft, gap) + pixels(wrapper.paddingRight, gap);
    return Math.max(1, Math.floor((this.clientWidth - padding + gap) / (min + gap)));
  }
  profile() {
    return activeProfile(this.config, this.capacity());
  }
  count() {
    return profileCount(this.config, this.profile());
  }
  headerFooter() {
    const header = HA.chrome(
      "hui-view-header",
      requiredElement<HTMLElement>(this.root, ".header"),
      this.header,
      this,
      this.config.header,
      this._badges,
    );
    if (header !== this.header) this.header?.remove();
    this.header = header;
    const footer = HA.chrome(
      "hui-view-footer",
      requiredElement<HTMLElement>(this.root, ".native-footer"),
      this.nativeFooter,
      this,
      this.config.footer,
    );
    if (footer !== this.nativeFooter) this.nativeFooter?.remove();
    this.nativeFooter = footer;
  }
  save(change: ViewChange) {
    return HA.updateView(this, change);
  }
  async addSection(col = this.count() - 1) {
    const target = HA.getSaveContext(this);
    if (
      !this._edit ||
      this.saving ||
      this.creatingSection ||
      this.drag ||
      this.layoutDraft ||
      this.nativeCreateError ||
      !target ||
      !HA.sectionState(this).ready
    )
      return;
    const profile = this.profile();
    if (col < 0 || col >= this.count()) return;
    this.creatingSection = true;
    this.schedule();
    try {
      if ((await HA.openNativeSection(this, profile, col)) && HA.currentTarget(this, target))
        this.notice.textContent = "";
    } catch (e) {
      if (!HA.currentTarget(this, target)) return;
      this.nativeCreateError = errorMessage(e);
      console.warn("Column Sections: native Add section unavailable", e);
      this.notice.textContent = "Native Add section unavailable: " + this.nativeCreateError;
    } finally {
      this.creatingSection = false;
      this.schedule();
    }
  }
  async commitMove(move: SectionMove, state: MainSortState) {
    await this.save((view) => {
      if (
        JSON.stringify(view.sections) !== state.snapshot ||
        profileCount(view, state.profile) !== state.lanes.length
      )
        throw Error("Layout changed during move");
      return moveSection(view, state.profile, move);
    });
  }
  makeColumn(index: number): ColumnElement {
    const lane = document.createElement("div");
    lane.className = "lane";
    const col = Object.assign(document.createElement("div"), {
      index,
      lane,
      add: null,
    });
    col.className = "column";
    lane.append(col);
    return col;
  }
  makeSection(section: HTMLElement): SectionWrapper {
    const node = document.createElement("div");
    node.className = "section";
    node.append(section);
    return {
      node,
      section,
      index: 0,
      footer: false,
      editor: null,
    };
  }
  makeAddButton(col: ColumnElement): HTMLButtonElement {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "column-add create-section";
    const ripple = document.createElement("ha-ripple");
    const icon = Object.assign(document.createElement("ha-svg-icon"), {
      path: "M13 3V11H21V3H13M3 21H11V13H3V21M3 3V11H11V3H3M13 16H16V13H18V16H21V18H18V21H16V18H13V16Z",
    });
    icon.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "add-section-label";
    add.append(ripple, icon, label);
    add.onclick = () => this.addSection(col.index);
    col.lane.append(add);
    col.add = add;
    return add;
  }
  unmountEditor() {
    this.mainSort.clear();
    for (const col of this._cols) {
      col.add?.remove();
      col.add = null;
    }
    for (const w of this._wrappers.values()) HA.unwrapSection(w);
    this.toolbar?.remove();
    this.toolbar = null;
  }
  updateEditor(ready: boolean) {
    if (!this._edit) {
      this.unmountEditor();
      return;
    }
    if (!this.toolbar) {
      const bar = document.createElement("div");
      bar.className = "layout-toolbar";
      bar.innerHTML =
        '<button type="button" class="layout-action layout-open"><ha-icon icon="mdi:view-column-outline"></ha-icon>Column layout</button>';
      requiredElement<HTMLButtonElement>(bar, "button").onclick = () => this.openLayout();
      this.page.insertBefore(bar, this.grid);
      this.toolbar = bar;
    }
    const sortable = ready && HA.available(this, "ha-sortable");
    const enabled = !this.saving && !this.layoutDraft && !this.creatingSection;
    for (const w of this._wrappers.values()) {
      identify(w.node, w.index);
      HA.sectionEditor(w, this, this.config.sections?.[w.index] || {}, ready);
    }
    const editorsAvailable = HA.available(this, "hui-section-edit-mode");
    if (!editorsAvailable) for (const w of this._wrappers.values()) HA.unwrapSection(w);
    if (sortable && editorsAvailable) this.mainSort.sync(this._cols, enabled);
    else this.mainSort.clear();
    const draggable = sortable && editorsAvailable && enabled && HA.available(this, "ha-sortable");
    for (const w of this._wrappers.values()) HA.bindHandle(w, this, draggable);
    for (const col of this._cols) {
      const add = col.add ?? this.makeAddButton(col);
      const text = this.creatingSection
        ? "Loading…"
        : this._hass?.localize?.("ui.panel.lovelace.editor.section.create_section") ||
          "Add section";
      add.disabled =
        !ready ||
        this.creatingSection ||
        this.saving ||
        !!this.nativeCreateError ||
        !HA.nativePickerAvailable();
      add.setAttribute("aria-label", text);
      add.title = this.nativeCreateError || text;
      requiredElement(add, ".add-section-label").textContent = text;
      add.toggleAttribute("data-loading", this.creatingSection);
    }
  }
  openLayout() {
    return editor.openLayout.call(this);
  }
  closeLayout(force = false) {
    return editor.closeLayout.call(this, force);
  }
  saveLayout() {
    return editor.saveLayout.call(this);
  }
  layoutButton(
    icon: string,
    label: string,
    action: () => void,
    disabled = false,
  ): HTMLButtonElement {
    return editor.layoutButton.call(this, icon, label, action, disabled);
  }
  layoutMove(index: number, col: number, slot: number) {
    return editor.layoutMove.call(this, index, col, slot);
  }
  layoutLabel(index: number) {
    return editor.layoutLabel.call(this, index);
  }
  renderLayout() {
    return editor.renderLayout.call(this);
  }
  refreshLayoutControls(ready: boolean) {
    return editor.refreshLayoutControls.call(this, ready);
  }
  private adoptReplacements(): boolean {
    let changed = false;
    for (const [section, wrapper] of this._wrappers) {
      if (this._sections[wrapper.index] !== section) continue;
      const parent = wrapper.editor ?? wrapper.node;
      if (section.parentElement === parent) continue;
      // hui-view replaces a failed hui-section directly in its current parent.
      const replacement = [...parent.children].find(
        (child): child is HTMLElement =>
          child instanceof HTMLElement &&
          child.localName === "hui-section" &&
          (child as NativeElement).path !== undefined &&
          HA.sectionPathMatches(child, this._path, wrapper.index),
      );
      if (!replacement || this._sections.includes(replacement)) continue;
      this._sections[wrapper.index] = replacement;
      this._wrappers.delete(section);
      wrapper.section = replacement;
      this._wrappers.set(replacement, wrapper);
      changed = true;
    }
    if (changed) this.mainSort.invalidate();
    return changed;
  }

  private observeSections() {
    this.sectionObserver.disconnect();
    for (const wrapper of this._wrappers.values()) {
      this.sectionObserver.observe(wrapper.node, { childList: true });
      if (wrapper.editor) this.sectionObserver.observe(wrapper.editor, { childList: true });
    }
  }

  placeSections({ columns, footer }: ResolvedLayout) {
    const count = columns.length;
    const desired = new Set(
      [...columns.flat(), ...footer].flatMap((index) => {
        const section = this._sections[index];
        return section instanceof HTMLElement && HA.sectionPathMatches(section, this._path, index)
          ? [section]
          : [];
      }),
    );
    const placed = new Set<HTMLElement>();
    for (const [s, w] of this._wrappers)
      if (!desired.has(s)) {
        w.node.remove();
        this._wrappers.delete(s);
      }
    while (this._cols.length < count) {
      const col = this.makeColumn(this._cols.length);
      this._cols.push(col);
      this.grid.append(col.lane);
    }
    const placeLane = (indices: number[], parent: HTMLElement, col: number) => {
      let position = 0;
      for (const index of indices) {
        const section = this._sections[index];
        if (
          !(section instanceof HTMLElement) ||
          !desired.has(section) ||
          !HA.sectionPathMatches(section, this._path, index) ||
          placed.has(section)
        )
          continue;
        placed.add(section);
        let wrapper = this._wrappers.get(section);
        if (!wrapper) {
          wrapper = this.makeSection(section);
          this._wrappers.set(section, wrapper);
        }
        wrapper.index = index;
        wrapper.footer = col === -1;
        place(parent, wrapper.node, position++);
      }
    };
    columns.forEach((indices, col) => placeLane(indices, this._cols[col], col));
    placeLane(footer, this.footer, -1);
    while (this._cols.length > count) this._cols.pop()!.lane.remove();
  }
  updateDiagnostics(sectionStatus: ReturnType<typeof HA.sectionState>, ready: boolean) {
    const issues: string[] = [];
    if (!sectionStatus.ready) issues.push(sectionStatus.detail);
    if (this.config.header?.card || this._badges.length) {
      if (!this.header) issues.push("Native header unavailable.");
    }
    if (this.config.footer?.card && !this.nativeFooter) issues.push("Native footer unavailable.");
    if (this._edit) {
      if (!ready && sectionStatus.ready) issues.push("Dashboard save context unavailable.");
      if (!HA.available(this, "hui-section-edit-mode"))
        issues.push("Native section editor unavailable.");
      if (!HA.available(this, "ha-sortable") || !HA.available(this, "hui-section-edit-mode"))
        issues.push("Dashboard dragging unavailable. Use Column layout to move sections.");
      if (this.nativeCreateError) issues.push("Add section unavailable: " + this.nativeCreateError);
      else if (!HA.nativePickerAvailable())
        issues.push("Native Add section loading or unavailable.");
    }
    requiredElement(this.root, ".compat-warning").textContent = issues.join(" ");
  }
  renderView() {
    if (this.drag) return;
    this.adoptReplacements();
    this.sectionObserver.disconnect();
    const profile = this.profile();
    const layout = resolveLayout(this.config, profile);
    this.renderedProfile = profile;
    const count = layout.columns.length;
    this.toggleAttribute("editing", this._edit);
    this.page.style.setProperty("--count", String(count));
    this.page.style.setProperty(
      "--section-gap",
      (this.config.column_layout?.section_gap ?? 24) + "px",
    );
    this.placeSections(layout);
    this.headerFooter();
    const status = HA.sectionState(this);
    const ready = status.ready && HA.canSave(this);
    this.updateEditor(ready);
    this.updateDiagnostics(status, ready);
    this.refreshLayoutControls(ready);
    this.observeSections();
  }
}
