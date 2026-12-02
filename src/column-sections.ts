import * as HA from "./ha-adapter";
import * as editor from "./layout-editor";
import { ConnectedSort } from "./connected-sort";
import type { Sortable, SortState } from "./connected-sort";
import type { NativeTag } from "./native-components";
import type { Draft, Profile, ResolvedLayout, ViewConfig, ViewChange } from "./types";
import type {
  AdapterHost,
  ConfigPath,
  HassContext,
  LovelaceContext,
  NativeElement,
  SectionWrapper,
} from "./ha-types";
import { requiredElement, iconElement, errorMessage } from "./dom";
import {
  activeProfile,
  profileCount,
  resolveLayout,
  appendPlacedSection,
  moveSection,
  moveInColumns,
  sectionIndex,
} from "./layout";
import { viewTemplate } from "./styles";
let sortableSequence = 0;
interface MainSortState extends SortState {
  count: number;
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
  sortable: Sortable | null;
}
export class Composition extends HTMLElement implements AdapterHost {
  config!: ViewConfig;
  _sections: unknown[] = [];
  sectionsReceived = false;
  sectionWaitExpired = false;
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
  readonly sortGroup = "column-sections-" + ++sortableSequence;
  readonly mainSort: ConnectedSort<MainSortState>;
  readonly draftSort: ConnectedSort<DraftSortState>;
  _hass: HassContext | undefined;
  _lovelace: LovelaceContext | undefined;
  _path: ConfigPath | undefined;
  header: NativeElement | null = null;
  nativeFooter: NativeElement | null = null;
  toolbar: HTMLDivElement | null = null;
  sectionTimer: ReturnType<typeof setTimeout> | undefined;
  nativeSubscription: (() => void) | undefined;
  nativeFailures = new Map<NativeTag, string>();
  nativeCreateReady = false;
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
          !HA.canSave(this) ||
          HA.sectionState(this).state !== "ready"
        )
          return null;
        const profile = this.profile();
        const { columns } = resolveLayout(this.config, profile);
        return {
          count: columns.length,
          profile,
          snapshot: JSON.stringify(this.config.sections),
          lanes: columns,
        };
      },
      readItem: (n) =>
        [...this._wrappers.values()].some((w) => w.node === n)
          ? sectionIndex(n.getAttribute("data-section-index"))
          : null,
      valid: (s) =>
        this.isConnected &&
        this._edit &&
        this.count() === s.count &&
        this.profile() === s.profile &&
        JSON.stringify(this.config.sections) === s.snapshot,
      onStart: () => this.setAttribute("sorting", ""),
      onEnd: (move, state, invalid) => {
        this.removeAttribute("sorting");
        if (!this.isConnected) return;
        if (move && state)
          this.move(move.from, move.col, move.slot, state.count, state.snapshot, state.profile);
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
        this.layoutDraft && !this.layoutSaving
          ? {
              profile: this.layoutProfile,
              lanes: this.layoutDraft[this.layoutProfile].map((l) => l.slice()),
            }
          : null,
      readItem: (n) =>
        n.classList.contains("layout-item") && !n.classList.contains("sortable-fallback")
          ? sectionIndex(n.getAttribute("data-index"))
          : null,
      valid: (s) =>
        !!this.layoutDraft &&
        s.profile === this.layoutProfile &&
        JSON.stringify(s.lanes) === JSON.stringify(this.layoutDraft[s.profile]),
      onEnd: (move, state) => {
        if (!this.layoutDraft) return;
        if (move && state) moveInColumns(this.layoutDraft[state.profile], move);
        this.renderLayout();
      },
    });
    this.root.innerHTML = viewTemplate;
    this.page = requiredElement<HTMLElement>(this.root, ".wrapper");
    this.grid = requiredElement<HTMLDivElement>(this.root, ".columns");
    this.footer = requiredElement<HTMLDivElement>(this.root, ".footer");
    this.notice = requiredElement<HTMLDivElement>(this.root, ".notice");
    this.ro = new ResizeObserver(() => this.schedule());
  }
  get drag() {
    return this.mainSort.active;
  }
  get layoutDrag() {
    return this.draftSort.active;
  }
  connectedCallback() {
    this.ro.observe(this);
    this.schedule();
    HA.observeNative(this);
  }
  disconnectedCallback() {
    this.closeLayout(true);
    HA.stopObserving(this);
    this.mainSort.cancel();
    this.removeAttribute("sorting");
    this.ro.disconnect();
    this.unmountEditor();
  }
  setConfig(c: ViewConfig) {
    this.mainSort.cancel();
    this.config = c;
    HA.watchSections(this);
    this.schedule();
  }
  set sections(s: unknown) {
    const next: unknown[] = Array.isArray(s) ? s : [];
    if (next.length !== this._sections.length || next.some((el, i) => el !== this._sections[i]))
      this.mainSort.cancel();
    this.sectionsReceived = Array.isArray(s);
    this._sections = next;
    HA.watchSections(this);
    this.schedule();
  }
  get sections() {
    return this._sections;
  }
  set badges(b: HTMLElement[] | null | undefined) {
    this._badges = b || [];
    this.schedule();
  }
  set hass(h: HassContext | undefined) {
    this._hass = h;
    HA.setHass(this, h);
    if (!this.header) this.schedule();
  }
  get hass() {
    return this._hass;
  }
  set lovelace(v: LovelaceContext | undefined) {
    this._lovelace = v;
    this._edit = !!v?.editMode;
    if (!this._edit) {
      this.mainSort.cancel();
      this.closeLayout(true);
    }
    this.schedule();
  }
  get lovelace() {
    return this._lovelace;
  }
  set path(p: ConfigPath | undefined) {
    if (JSON.stringify(p) !== JSON.stringify(this._path)) this.mainSort.cancel();
    this._path = p;
    HA.watchSections(this);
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
  place(parent: HTMLElement, node: HTMLElement, i: number) {
    const before = parent.children[i] || null;
    if (before === node) return;
    const movable = parent as HTMLElement & {
      moveBefore?: (node: Node, before: Node | null) => void;
    };
    if (movable.moveBefore && parent.isConnected && node.isConnected) {
      try {
        movable.moveBefore(node, before);
        return;
      } catch {}
    }
    parent.insertBefore(node, before);
  }
  capacity() {
    const style = getComputedStyle(this);
    const gap = parseFloat(style.getPropertyValue("--column-gap")) || 32;
    const min = parseFloat(style.getPropertyValue("--column-min-width")) || 320;
    return Math.max(1, Math.floor((this.clientWidth - gap) / (min + gap)));
  }
  profile() {
    return activeProfile(this.config, this.capacity());
  }
  count() {
    return profileCount(this.config, this.profile());
  }
  headerFooter() {
    const fallback = requiredElement<HTMLElement>(this.root, ".fallback"),
      box = requiredElement<HTMLElement>(this.root, ".badges");
    const header = HA.chrome(
      "hui-view-header",
      requiredElement<HTMLElement>(this.root, ".header"),
      this.header,
      this,
      this.config.header,
    );
    if (header) {
      this.header = header;
      fallback.hidden = true;
    } else {
      this.header?.remove();
      this.header = null;
      fallback.hidden = false;
      requiredElement(fallback, "h1").textContent =
        this.config.column_layout?.title || this.config.title || "";
      const keep = new Set<Element>(this._badges);
      for (const n of [...box.children]) if (!keep.has(n)) n.remove();
      this._badges.forEach((b, i) => this.place(box, b, i));
    }
    const footer = HA.chrome(
      "hui-view-footer",
      requiredElement<HTMLElement>(this.root, ".native-footer"),
      this.nativeFooter,
      this,
      this.config.footer,
    );
    if (footer) this.nativeFooter = footer;
    else {
      this.nativeFooter?.remove();
      this.nativeFooter = null;
    }
  }
  save(change: ViewChange) {
    return HA.updateView(this, change);
  }
  async addSection(col = this.count() - 1) {
    if (
      !this._edit ||
      this.saving ||
      this.creatingSection ||
      this.drag ||
      this.layoutDraft ||
      !HA.canSave(this) ||
      HA.sectionState(this).state !== "ready"
    )
      return;
    const profile = this.profile();
    if (col < 0 || col >= this.count()) return;
    if (this.nativeCreateError)
      return this.save((v) =>
        appendPlacedSection(
          v,
          {
            type: "grid",
            cards: [
              {
                type: "heading",
                heading:
                  this._hass?.localize?.(
                    "ui.panel.lovelace.editor.section.default_section_title",
                  ) || "New section",
              },
            ],
          },
          profile,
          col,
        ),
      );
    this.creatingSection = true;
    this.schedule();
    try {
      if (await HA.openNativeSection(this, profile, col)) this.notice.textContent = "";
    } catch (e) {
      this.nativeCreateError = errorMessage(e);
      console.warn("Column Sections: native Add section unavailable", e);
      this.notice.textContent =
        "Native Add section unavailable. Use Add empty section, or retry native loading in Column layout.";
    } finally {
      this.creatingSection = false;
      this.schedule();
    }
  }
  move(
    index: number,
    col: number,
    slot: number,
    count: number,
    snapshot = JSON.stringify(this.config.sections),
    profile = this.profile(),
  ) {
    return this.save((v) => {
      if (JSON.stringify(v.sections) !== snapshot || profileCount(v, profile) !== count)
        throw Error("Layout changed during move");
      return moveSection(v, profile, { from: index, col, slot });
    });
  }
  moveColumn(index: number, col: number, count: number) {
    const profile = this.profile();
    const { columns } = resolveLayout(this.config, profile);
    if (columns.length !== count || !columns[col]) return Promise.resolve(false);
    return this.move(index, col, columns[col].length, count, undefined, profile);
  }
  step(w: SectionWrapper, delta: number) {
    if (w.footer) return;
    const profile = this.profile();
    const { columns } = resolveLayout(this.config, profile);
    const lane = columns[w.col];
    if (!lane) return;
    const i = lane.indexOf(w.index);
    if (i >= 0 && i + delta >= 0 && i + delta < lane.length)
      this.move(w.index, w.col, i + delta, columns.length, undefined, profile);
  }
  makeColumn(index: number): ColumnElement {
    const lane = document.createElement("div");
    lane.className = "lane";
    const col = Object.assign(document.createElement("div"), {
      index,
      lane,
      add: null,
      sortable: null,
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
      col: 0,
      footer: false,
      editor: null,
      controls: null,
      select: null,
      fallback: null,
      sig: null,
      handle: null,
      oldTouch: "",
      oldCursor: "",
      oldHidden: false,
      key: null,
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
  makeSectionControls(w: SectionWrapper) {
    const controls = document.createElement("div");
    controls.className = "section-controls";
    const fallback = document.createElement("button");
    fallback.type = "button";
    fallback.className = "drag-fallback handle";
    fallback.title = "Drag section";
    fallback.setAttribute("aria-label", "Drag section");
    const icon = iconElement("mdi:drag");
    fallback.append(icon);
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Section column");
    Object.assign(w, { controls, select, fallback, sig: null });
    select.onchange = () => this.moveColumn(w.index, Number(select.value), this.count());
    controls.append(fallback, select);
    for (const [name, delta] of [
      ["Move section up", -1],
      ["Move section down", 1],
    ] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.title = name;
      b.setAttribute("aria-label", name);
      const i = iconElement(delta < 0 ? "mdi:chevron-up" : "mdi:chevron-down");
      b.append(i);
      b.onclick = () => this.step(w, delta);
      controls.append(b);
    }
    w.node.append(controls);
  }
  unwrapColumn(col: ColumnElement) {
    if (!col.sortable) return;
    const sort = col.sortable;
    this.mainSort.detach(sort);
    this.place(col.lane, col, 0);
    sort.remove();
    col.sortable = null;
  }
  unmountEditor() {
    for (const col of this._cols) {
      this.unwrapColumn(col);
      col.add?.remove();
      col.add = null;
    }
    for (const w of this._wrappers.values()) {
      HA.unwrapSection(w, this);
      w.controls?.remove();
      w.controls = w.select = w.fallback = null;
    }
    this.toolbar?.remove();
    this.toolbar = null;
  }
  updateEditor(count: number, ready: boolean) {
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
    for (const col of this._cols) {
      if (ready && HA.available(this, "ha-sortable")) {
        try {
          if (!col.sortable)
            col.sortable = this.mainSort.attach(col, col.index, (sort) => {
              this.place(col.lane, sort, 0);
              try {
                this.place(sort, col, 0);
              } catch (e) {
                this.place(col.lane, col, 0);
                throw e;
              }
            });
          this.mainSort.enable(col.sortable, !this.saving);
        } catch (e) {
          HA.reportFailure(this, "ha-sortable", e);
        }
      }
      const add = col.add ?? this.makeAddButton(col);
      const text = this.creatingSection
        ? "Loading…"
        : this.nativeCreateError
          ? "Add empty section"
          : this._hass?.localize?.("ui.panel.lovelace.editor.section.create_section") ||
            "Add section";
      add.disabled = !ready || !!this.creatingSection || !!this.saving;
      add.setAttribute("aria-label", text);
      add.title = text;
      requiredElement(add, ".add-section-label").textContent = text;
      add.toggleAttribute("data-fallback", !!this.nativeCreateError || !!this.creatingSection);
    }
    const sortable = ready && HA.available(this, "ha-sortable");
    if (!sortable) for (const col of this._cols) this.unwrapColumn(col);
    for (const w of this._wrappers.values()) {
      if (!w.controls) this.makeSectionControls(w);
      const { controls, select, fallback } = w;
      if (!controls || !select || !fallback) continue;
      w.node.dataset.sectionIndex = String(w.index);
      HA.itemData(w.node, w.index);
      HA.sectionEditor(w, this, this.config.sections?.[w.index] || {}, ready);
      if (w.sig !== String(count)) {
        select.replaceChildren(
          ...Array.from({ length: count }, (_, i) => new Option("Column " + (i + 1), String(i))),
        );
        w.sig = String(count);
      }
      select.value = String(w.col);
      if (!sortable) {
        controls.hidden = !!w.footer;
        fallback.hidden = true;
        if (w.handle) w.handle.hidden = true;
      }
      for (const control of controls.querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
        "button,select",
      ))
        control.disabled = !ready || !!this.saving;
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
  refreshCompatibility() {
    return editor.refreshCompatibility.call(this);
  }
  placeSections({ columns, footer }: ResolvedLayout) {
    const count = columns.length;
    const live = new Set(this._sections);
    for (const [s, w] of this._wrappers)
      if (!live.has(s)) {
        HA.detachHandle(w);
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
        if (!(section instanceof HTMLElement)) continue;
        let wrapper = this._wrappers.get(section);
        if (!wrapper) {
          wrapper = this.makeSection(section);
          this._wrappers.set(section, wrapper);
        }
        wrapper.index = index;
        wrapper.col = col;
        wrapper.footer = col === -1;
        this.place(parent, wrapper.node, position++);
      }
    };
    columns.forEach((indices, col) => placeLane(indices, this._cols[col], col));
    placeLane(footer, this.footer, -1);
    while (this._cols.length > count) {
      const col = this._cols.pop()!;
      this.unwrapColumn(col);
      col.lane.remove();
    }
  }
  updateDiagnostics(sectionStatus: ReturnType<typeof HA.sectionState>) {
    const c = this.config,
      issues = [];
    if (sectionStatus.state === "incompatible")
      issues.push(
        "Column Sections: native section content is incomplete (" +
          sectionStatus.detail +
          "). Layout editing is disabled.",
      );
    else if (sectionStatus.state === "loading" && c.sections?.length)
      issues.push("Loading sections…");
    if (c.footer?.card && !HA.available(this, "hui-view-footer"))
      issues.push("Native footer unavailable.");
    if (c.header?.card && !HA.available(this, "hui-view-header"))
      issues.push("Native header unavailable.");
    if (this._edit && sectionStatus.state === "ready") {
      if (!HA.available(this, "hui-section-edit-mode"))
        issues.push("Native section editor unavailable; layout controls remain available.");
      if (!HA.available(this, "ha-sortable"))
        issues.push("Drag and drop unavailable; use movement controls.");
    }
    requiredElement(this.root, ".compat-warning").textContent = issues.join(" ");
    this.refreshCompatibility();
  }
  renderView() {
    const layout = resolveLayout(this.config, this.profile());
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
    this.updateEditor(count, status.state === "ready" && HA.canSave(this));
    this.updateDiagnostics(status);
  }
}
