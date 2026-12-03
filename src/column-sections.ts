import * as HA from "./ha-adapter";
import { LayoutEditor } from "./layout-editor";
import { ConnectedSort, identify } from "./connected-sort";
import type { SortState } from "./connected-sort";
import type { NativeTag } from "./native-components";
import type { Profile, ResolvedLayout, SectionMove, ViewConfig, ViewChange } from "./types";
import type {
  AdapterHost,
  ConfigPath,
  HassContext,
  LovelaceContext,
  NativeElement,
  SectionWrapper,
} from "./ha-types";
import { requiredElement, errorMessage, place } from "./dom";
import { activeProfile, profileCount, resolveLayout, moveSection } from "./layout";
import { viewTemplate } from "./styles";
let sortableSequence = 0;
interface MainSortState extends SortState {
  profile: Profile;
  snapshot: string;
}
interface ColumnElement extends HTMLDivElement {
  index: number;
  lane: HTMLDivElement;
  add: HTMLButtonElement | null;
}
/**
 * Responsive dashboard view for Column Sections.
 * Receives configuration and native sections from Home Assistant, arranges them
 * for the current width and coordinates layout editing and configuration saves.
 */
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
  readonly sortGroup = "column-sections-" + ++sortableSequence;
  readonly mainSort: ConnectedSort<MainSortState>;
  _hass: HassContext | undefined;
  _lovelace: LovelaceContext | undefined;
  _path: ConfigPath | undefined;
  header: NativeElement | null = null;
  nativeFooter: NativeElement | null = null;
  toolbar: HTMLDivElement | null = null;
  nativeSubscription: (() => void) | undefined;
  nativeFailures = new Map<NativeTag, string>();
  connection = 0;
  saving = false;
  creatingSection = false;
  private layoutEditor: LayoutEditor | null = null;

  /** Set up the view DOM, drag controller and observers. */
  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });

    // Configure drag transactions against the current view snapshot.
    this.mainSort = new ConnectedSort<MainSortState>({
      group: this.sortGroup,
      available: () => HA.available(this, "ha-sortable"),
      onFailure: (error) => HA.reportFailure(this, "ha-sortable", error),
      itemSelector: ".section",
      handleSelector: ".section-actions .handle",
      // Capture the section configuration and lanes before a drag.
      snapshot: () => {
        if (
          !this.config ||
          !this._edit ||
          this.saving ||
          this.creatingSection ||
          this.layoutEditor ||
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
      // Adopt native replacements before accepting a drop; a replacement invalidates the drag.
      valid: (s) =>
        this.isConnected &&
        this._edit &&
        !this.saving &&
        !this.layoutEditor &&
        !this.adoptReplacements() &&
        HA.canSave(this) &&
        this.count() === s.lanes.length &&
        this.profile() === s.profile &&
        JSON.stringify(this.config.sections) === s.snapshot,
      onStart: () => this.setAttribute("sorting", ""),
      onEnd: (move, state, reason) => {
        this.removeAttribute("sorting");
        if (!this.isConnected) return;
        if (move && state) void this.commitMove(move, state);
        else {
          if (reason) this.notice.textContent = "Section move cancelled: " + reason + ".";
          this.schedule();
        }
      },
    });

    // Mount the view template and prepare the size and section observers.
    this.root.innerHTML = viewTemplate;
    this.page = requiredElement<HTMLElement>(this.root, ".wrapper");
    this.grid = requiredElement<HTMLDivElement>(this.root, ".columns");
    this.footer = requiredElement<HTMLDivElement>(this.root, ".footer");
    this.notice = requiredElement<HTMLDivElement>(this.root, ".notice");
    this.ro = new ResizeObserver(() => {
      if (this.config && this.profile() !== this.renderedProfile) this.schedule();
    });
    this.sectionObserver = new MutationObserver(() => {
      if (this.adoptReplacements()) this.schedule();
    });
  }

  get drag() {
    return this.mainSort.active;
  }

  /** Start observing the view and native components when attached. */
  connectedCallback() {
    this.connection++;
    this.ro.observe(this);
    this.schedule();
    HA.observeNative(this);
  }

  /** Release observers and editing UI when detached. */
  disconnectedCallback() {
    this.layoutEditor?.dispose();
    HA.stopObserving(this);
    this.removeAttribute("sorting");
    this.ro.disconnect();
    this.sectionObserver.disconnect();
    this.adoptReplacements();
    this.unmountEditor();
  }

  /** Accept the view configuration, invalidate any drag and schedule a render. */
  setConfig(c: ViewConfig) {
    this.mainSort.invalidate();
    this.config = c;
    this.schedule();
  }

  /** Accept the native sections and invalidate a drag if their identities change. */
  set sections(s: unknown) {
    const next: unknown[] = Array.isArray(s) ? s : [];
    if (next.length !== this._sections.length || next.some((el, i) => el !== this._sections[i]))
      this.mainSort.invalidate();
    this._sections = next.slice();
    this.schedule();
  }

  /** Return the current mutable section array, including unresolved entries from Home Assistant. */
  get sections(): unknown[] {
    return this._sections;
  }

  /** Accept the native badges and schedule a render. */
  set badges(b: HTMLElement[] | null | undefined) {
    this._badges = b || [];
    this.schedule();
  }

  /** Update the Home Assistant context and pass it to mounted native components. */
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

  /** Update dashboard context and editing state, closing sessions tied to an old target. */
  set lovelace(v: LovelaceContext | undefined) {
    if (this._lovelace?.urlPath !== v?.urlPath || this._lovelace?.saveConfig !== v?.saveConfig) {
      this.mainSort.invalidate();
      this.layoutEditor?.dispose();
    }
    this._lovelace = v;
    this._edit = !!v?.editMode;
    if (!this._edit) {
      this.layoutEditor?.dispose();
      this.mainSort.clear();
    }
    this.schedule();
  }

  get lovelace() {
    return this._lovelace;
  }

  /** Update the view path and invalidate edits tied to a different path. */
  set path(p: ConfigPath | undefined) {
    if (JSON.stringify(p) !== JSON.stringify(this._path)) {
      this.mainSort.invalidate();
      this.layoutEditor?.dispose();
    }
    this._path = p;
    this.schedule();
  }

  get path() {
    return this._path;
  }

  /** Coalesce render requests; render when connected, configured and not dragging. */
  schedule() {
    if (this._pending) return;
    this._pending = true;
    queueMicrotask(() => {
      this._pending = false;
      if (this.isConnected && this.config && !this.drag) this.renderView();
    });
  }

  /** Calculate placement for the current profile and update the DOM, editing UI and diagnostics. */
  renderView() {
    if (this.drag) return;

    // Adopt replacements and pause observation while rearranging the DOM.
    this.adoptReplacements();
    this.sectionObserver.disconnect();

    // Resolve the layout and apply its sizing.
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

    // Place sections, header and footer.
    this.placeSections(layout);
    this.headerFooter();

    // Refresh editing controls and diagnostics before resuming observation.
    const status = HA.sectionState(this);
    const ready = status.ready && HA.canSave(this);
    this.updateEditor(ready);
    this.updateDiagnostics(status, ready);
    this.layoutEditor?.refresh(ready);
    this.observeSections();
  }

  /** Calculate column capacity from the view width and CSS sizing, with a minimum of one. */
  capacity() {
    const pixels = (value: string, fallback: number) => {
      const parsed = parseFloat(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    // Read the column sizing and spacing from CSS.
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

    // A row of n columns has n - 1 gaps, so add one gap to the available width.
    const padding = pixels(wrapper.paddingLeft, gap) + pixels(wrapper.paddingRight, gap);
    return Math.max(1, Math.floor((this.clientWidth - padding + gap) / (min + gap)));
  }

  profile() {
    return activeProfile(this.config, this.capacity());
  }

  /** Return the configured column count, rather than the number that fits at minimum width. */
  count() {
    return profileCount(this.config, this.profile());
  }

  /** Synchronize native header and footer elements with the current configuration. */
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

  /**
   * Submit a view configuration change for persistence through Home Assistant.
   * Resolve to true on success, or false if saving is skipped, unavailable or fails.
   */
  save(change: ViewChange) {
    return HA.updateView(this, change);
  }

  /**
   * Open the native section picker for a destination column when editing is ready.
   * Report failures in the view if the save target is still current.
   */
  async addSection(col = this.count() - 1) {
    // Check that the view can start a section creation session.
    const target = HA.getSaveContext(this);
    if (
      !this._edit ||
      this.saving ||
      this.creatingSection ||
      this.drag ||
      this.layoutEditor ||
      !target ||
      !HA.sectionState(this).ready
    )
      return;
    const profile = this.profile();
    if (col < 0 || col >= this.count()) return;

    // Keep competing edits disabled while the picker is open.
    this.creatingSection = true;
    this.schedule();
    try {
      if ((await HA.openNativeSection(this, profile, col)) && HA.currentTarget(this, target))
        this.notice.textContent = "";
    } catch (e) {
      if (!HA.currentTarget(this, target)) return;
      console.warn("Column Sections: native Add section unavailable", e);
      this.notice.textContent = "Add section failed: " + errorMessage(e);
    } finally {
      this.creatingSection = false;
      this.schedule();
    }
  }

  /** Submit a drag result through the save adapter, rejecting stale section layouts. */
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

  /** Create a column element and its outer lane. */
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

  /** Wrap a native section in a movable container. */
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

  /** Create and mount the Add section control for a column. */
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

  /** Remove drag controls, native section editors and the layout toolbar. */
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

  /** Synchronize editing controls with the current view and native component availability. */
  updateEditor(ready: boolean) {
    if (!this._edit) {
      this.unmountEditor();
      return;
    }

    // Mount the layout toolbar if needed.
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
    const enabled = !this.saving && !this.layoutEditor && !this.creatingSection;
    requiredElement<HTMLButtonElement>(this.toolbar, "button").disabled = !ready || !enabled;

    // Mount native section editors and update drag handles.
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

    // Update each column's Add section control.
    for (const col of this._cols) {
      const add = col.add ?? this.makeAddButton(col);
      const text = this.creatingSection
        ? "Loading…"
        : this._hass?.localize?.("ui.panel.lovelace.editor.section.create_section") ||
          "Add section";
      add.disabled = !ready || !enabled || !HA.nativePickerAvailable();
      add.setAttribute("aria-label", text);
      add.title = text;
      requiredElement(add, ".add-section-label").textContent = text;
      add.toggleAttribute("data-loading", this.creatingSection);
    }
  }

  /** Open a layout editing session for the current save target. */
  openLayout() {
    if (
      !this.isConnected ||
      !this._edit ||
      this.saving ||
      this.creatingSection ||
      this.drag ||
      this.layoutEditor ||
      !HA.sectionState(this).ready
    )
      return;
    // Capture the save target for the lifetime of the dialog.
    const target = HA.captureSaveContext(this);
    if (!target) return;
    const session = new LayoutEditor(
      this,
      target,
      this.profile(),
      this.sortGroup + "-layout",
      (restoreFocus) => {
        if (this.layoutEditor !== session) return;
        this.layoutEditor = null;
        this.schedule();
        if (restoreFocus)
          queueMicrotask(() => {
            if (!this.layoutEditor && this._edit && HA.currentTarget(this, target))
              this.toolbar?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
          });
      },
    );
    this.layoutEditor = session;
    session.open(this.root);
    this.schedule();
  }

  /**
   * Adopt matching native section replacements in the section array and wrappers.
   * Return true and invalidate dragging if any section was replaced.
   */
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

  /** Observe mounted wrappers for native section replacements. */
  private observeSections() {
    this.sectionObserver.disconnect();
    for (const wrapper of this._wrappers.values()) {
      this.sectionObserver.observe(wrapper.node, { childList: true });
      if (wrapper.editor) this.sectionObserver.observe(wrapper.editor, { childList: true });
    }
  }

  /** Arrange native section elements in the DOM according to the resolved layout, reusing wrappers. */
  placeSections({ columns, footer }: ResolvedLayout) {
    const count = columns.length;
    // Resolve configured indices to unique native elements for this view.
    const desiredSections = new Set<HTMLElement>();
    const resolveLaneSections = (indices: number[]) =>
      indices.flatMap((index) => {
        const section = this._sections[index];
        if (
          !(section instanceof HTMLElement) ||
          desiredSections.has(section) ||
          !HA.sectionPathMatches(section, this._path, index)
        )
          return [];
        desiredSections.add(section);
        return [{ index, section }];
      });
    const lanes = columns.map(resolveLaneSections);
    const footerLane = resolveLaneSections(footer);

    // Remove obsolete wrappers and prepare the required columns.
    for (const [section, wrapper] of this._wrappers)
      if (!desiredSections.has(section)) {
        wrapper.node.remove();
        this._wrappers.delete(section);
      }
    while (this._cols.length < count) {
      const col = this.makeColumn(this._cols.length);
      this._cols.push(col);
      this.grid.append(col.lane);
    }

    // Reuse existing wrappers so native section elements survive layout changes.
    const placeLaneSections = (
      items: ReturnType<typeof resolveLaneSections>,
      parent: HTMLElement,
      isFooter: boolean,
    ) => {
      let position = 0;
      for (const { index, section } of items) {
        let wrapper = this._wrappers.get(section);
        if (!wrapper) {
          wrapper = this.makeSection(section);
          this._wrappers.set(section, wrapper);
        }
        wrapper.index = index;
        wrapper.footer = isFooter;
        place(parent, wrapper.node, position++);
      }
    };
    lanes.forEach((items, col) => placeLaneSections(items, this._cols[col], false));
    placeLaneSections(footerLane, this.footer, true);

    // Remove surplus columns only after relocating their sections.
    while (this._cols.length > count) this._cols.pop()!.lane.remove();
  }

  /** Display missing content, save context or editing capabilities. */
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
      if (!HA.nativePickerAvailable()) issues.push("Native Add section loading or unavailable.");
    }
    requiredElement(this.root, ".compat-warning").textContent = issues.join(" ");
  }
}
