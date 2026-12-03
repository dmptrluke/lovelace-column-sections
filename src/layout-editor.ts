import * as HA from "./ha-adapter";
import { ConnectedSort, identify } from "./connected-sort";
import { createDraft, changeColumnCount, applyDraft, moveInColumns, removeColumn } from "./layout";
import { profiles, limits } from "./types";
import type { Profile, Draft, Lanes, SectionMove } from "./types";
import type { SaveHost, NativeHost, SaveContext } from "./ha-types";
import { requiredElement, iconElement, errorMessage } from "./dom";

type EditorHost = SaveHost & NativeHost;
interface DraftSortState {
  profile: Profile;
  lanes: Lanes;
}

/**
 * Dialog for editing responsive column arrangements.
 * Maintains a local draft across profile switches and saves all profiles together.
 */
export class LayoutEditor {
  private readonly dialog = document.createElement("dialog");
  private readonly draft: Draft;
  private readonly original: Draft;
  private readonly sort: ConnectedSort<DraftSortState>;
  private readonly count: HTMLSelectElement;
  private readonly board: HTMLElement;
  private readonly tabs: HTMLButtonElement[];
  private saving = false;
  private disposed = false;

  /** Capture the initial layout and construct the dialog and drag controller. */
  constructor(
    private readonly host: EditorHost,
    private readonly target: SaveContext,
    private profile: Profile,
    group: string,
    private readonly onClose: (restoreFocus: boolean) => void,
  ) {
    // Keep the original arrangement for change detection and edit a separate copy.
    this.original = createDraft(target.view);
    this.draft = structuredClone(this.original);

    // Restrict drag transactions to the current draft profile.
    this.sort = new ConnectedSort<DraftSortState>({
      group,
      available: () => HA.available(host, "ha-sortable"),
      onFailure: (error) => HA.reportFailure(host, "ha-sortable", error),
      itemSelector: ".layout-item",
      handleSelector: ".layout-handle",
      snapshot: () =>
        this.canInteract()
          ? { profile: this.profile, lanes: this.lanes.map((lane) => lane.slice()) }
          : null,
      valid: (state) =>
        !this.disposed &&
        !this.saving &&
        !host.saving &&
        host._edit &&
        HA.currentTarget(host, target) &&
        state.profile === this.profile &&
        HA.sameConfig(state.lanes, this.lanes),
      onStart: () => this.refresh(),
      onEnd: (move, _state, reason) => {
        if (this.disposed) return;
        requiredElement(this.dialog, ".layout-error").textContent = reason
          ? "Section move cancelled: " + reason + "."
          : "";
        if (reason || (move && moveInColumns(this.lanes, move))) this.renderBoard();
        else this.refresh();
      },
    });

    // Build the dialog and bind its controls.
    const dialog = this.dialog;
    dialog.className = "layout-dialog";
    dialog.setAttribute("aria-labelledby", "column-layout-title");
    dialog.innerHTML = `
      <div class="layout-head">
        <h2 id="column-layout-title">Column layout</h2>
        <button type="button" class="layout-icon layout-close" aria-label="Close">
          <ha-icon icon="mdi:close"></ha-icon>
        </button>
      </div>
      <div class="layout-body">
        <div class="layout-tabs" role="group" aria-label="Responsive layout"></div>
        <div class="layout-summary">
          <span class="layout-hint"></span>
          <label class="layout-count">Columns <select aria-label="Column count"></select></label>
        </div>
        <div class="layout-board ha-scrollbar"></div>
        <div class="layout-hint">Drag sections between columns or use the arrow controls. Removing a column keeps all of its sections.</div>
        <div class="layout-error" role="alert"></div>
        <div class="layout-status" role="status"></div>
      </div>
      <div class="layout-actions">
        <button type="button" class="layout-action layout-cancel">Cancel</button>
        <button type="button" class="layout-action primary layout-save">Save</button>
      </div>`;
    for (const selector of [".layout-close", ".layout-cancel"])
      requiredElement<HTMLButtonElement>(dialog, selector).onclick = () => this.requestClose();
    this.saveButton.onclick = () => void this.save();
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.requestClose();
    });
    dialog.addEventListener("close", () => this.dispose(true));
    this.count = requiredElement<HTMLSelectElement>(dialog, ".layout-count select");
    this.board = requiredElement(dialog, ".layout-board");

    // Create the responsive profile tabs.
    this.tabs = profiles.map((profile) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = profile[0].toUpperCase() + profile.slice(1);
      button.onclick = () => {
        if (!this.canInteract() || this.profile === profile) return;
        this.profile = profile;
        this.renderProfile();
      };
      return button;
    });
    requiredElement(dialog, ".layout-tabs").append(...this.tabs);
    this.count.onchange = () => {
      if (!this.canInteract()) return;
      this.draft[this.profile] = changeColumnCount(
        this.lanes,
        this.profile,
        Number(this.count.value),
      );
      this.renderBoard();
    };
  }

  /** Mount and show the dialog, reporting errors to the host view. */
  open(root: ShadowRoot) {
    root.append(this.dialog);
    try {
      this.renderProfile();
      this.dialog.showModal();
    } catch (error) {
      this.dispose();
      this.host.notice.textContent = "Column layout unavailable: " + errorMessage(error);
    }
  }

  /** Close the session once, release drag controls and tell the host whether to restore focus. */
  dispose(restoreFocus = false) {
    if (this.disposed) return;
    this.disposed = true;
    this.sort.clear();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.onClose(restoreFocus);
  }

  /** Update control availability and status, closing the dialog if its target changed. */
  refresh(ready = this.targetReady()) {
    if (this.disposed) return;
    if (!HA.currentTarget(this.host, this.target) || !this.host._edit) {
      this.dispose();
      return;
    }

    // Synchronize drag availability and determine the current editing status.
    const unchanged = this.baselineMatches();
    const saving = this.saving || this.host.saving;
    const busy = saving || this.sort.active;
    this.sort.sync([...this.board.querySelectorAll<HTMLElement>(".layout-list")], !saving);
    const sortable = HA.available(this.host, "ha-sortable");
    requiredElement(this.dialog, ".layout-status").textContent = this.saving
      ? "Saving layout…"
      : !unchanged
        ? "Dashboard changed; close and reopen the layout editor."
        : !ready
          ? "Layout saving unavailable: dashboard context or section content is incomplete."
          : !sortable
            ? "Drag and drop unavailable. Use the arrow controls."
            : "";

    // Apply the current interaction state to the controls.
    this.saveButton.disabled = busy || !ready || !unchanged;
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>(
      "button:not(.layout-save)",
    ))
      button.disabled = busy || button.dataset.unavailable === "true";
    this.count.disabled = busy || limits[this.profile] === 1;
    for (const handle of this.board.querySelectorAll<HTMLElement>(".layout-handle"))
      handle.hidden = saving || !sortable;
  }

  /** Close the dialog when no save or drag is in progress. */
  private requestClose() {
    if (this.canInteract()) this.dispose(true);
  }

  /** Return the mutable draft lanes for the selected profile. */
  private get lanes() {
    return this.draft[this.profile];
  }

  private get saveButton() {
    return requiredElement<HTMLButtonElement>(this.dialog, ".layout-save");
  }

  /** Return whether the session is active, no save is running and no drag is active. */
  private canInteract() {
    return !this.disposed && !this.saving && !this.host.saving && !this.sort.active;
  }

  /** Check whether the host configuration still matches the captured view. */
  private baselineMatches() {
    return HA.sameConfig(this.host.config, this.target.view);
  }

  /** Check whether the captured view is still editable and can be saved. */
  private targetReady() {
    return (
      HA.currentTarget(this.host, this.target) &&
      this.host._edit &&
      HA.sectionState(this.host).ready &&
      HA.canSave(this.host)
    );
  }

  /**
   * Submit the draft as a view configuration change if the original view is still current.
   * Close on success or no changes; display errors if persistence fails.
   */
  private async save() {
    // Check the save target and close the dialog if the draft is unchanged.
    if (!this.canInteract() || !this.targetReady() || !this.baselineMatches()) {
      this.refresh();
      return;
    }
    if (HA.sameConfig(this.draft, this.original)) {
      this.dispose(true);
      return;
    }

    // Save all profiles together, checking the target again before writing.
    this.saving = true;
    this.refresh();
    const ok = await HA.updateView(this.host, (view) => {
      if (!HA.currentTarget(this.host, this.target) || !HA.sameConfig(view, this.target.view))
        throw Error("Dashboard changed; close and reopen the layout editor.");
      return applyDraft(view, this.draft);
    });

    // The host may have closed the session during the save.
    if (this.disposed) return;
    this.saving = false;
    if (ok) this.dispose(true);
    else {
      requiredElement(this.dialog, ".layout-error").textContent =
        this.host.notice.textContent || "Could not save layout.";
      this.refresh();
    }
  }

  /** Update the profile controls and render its draft columns. */
  private renderProfile() {
    this.tabs.forEach((button, index) =>
      button.setAttribute("aria-pressed", String(profiles[index] === this.profile)),
    );
    this.count.replaceChildren(
      ...Array.from(
        { length: limits[this.profile] },
        (_, i) => new Option(String(i + 1), String(i + 1)),
      ),
    );
    requiredElement(this.dialog, ".layout-hint").textContent = {
      mobile: "Single-column reading order",
      tablet: "Medium-width layout",
      desktop: "Wide-screen layout",
    }[this.profile];
    this.renderBoard();
  }

  /** Rebuild the selected profile's column controls and restore keyboard focus. */
  private renderBoard(focusGroup?: string) {
    if (this.disposed || this.sort.active) return;

    // Capture keyboard focus before rebuilding the board.
    const focused = (this.dialog.getRootNode() as ShadowRoot).activeElement as HTMLElement | null;
    const group = focused?.dataset.focusGroup && (focusGroup ?? focused.dataset.focusGroup);
    const action = focused?.dataset.action;
    const lanes = this.lanes;
    this.count.value = String(lanes.length);
    this.board.style.setProperty("--draft-count", String(lanes.length));
    // Release sortable bindings before replacing their DOM elements.
    this.sort.clear();
    this.board.replaceChildren();

    // Build the selected profile's columns.
    lanes.forEach((_lane, col) => this.board.append(this.createColumn(lanes, col)));
    this.refresh();

    // Restore focus to the corresponding action or another available control.
    if (group) {
      const candidates = [
        ...this.board.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
      ].filter((button) => button.dataset.focusGroup === group);
      (
        candidates.find((button) => button.dataset.action === action) ??
        candidates[0] ??
        this.tabs[profiles.indexOf(this.profile)]
      )?.focus();
    }
  }

  /** Create a column panel with controls that edit the supplied draft arrangement. */
  private createColumn(lanes: Lanes, col: number): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "layout-lane";
    const header = document.createElement("div");
    header.className = "layout-lane-head";
    const name = document.createElement("span");
    const title = "Column " + (col + 1);
    name.textContent = title;
    const shift = (delta: number) => {
      [lanes[col], lanes[col + delta]] = [lanes[col + delta], lanes[col]];
      this.renderBoard("column-" + (col + delta));
    };
    const columnGroup = "column-" + col;
    header.append(
      name,
      this.createActionButton(
        "mdi:chevron-left",
        "Move " + title + " left",
        columnGroup,
        () => shift(-1),
        col === 0,
      ),
      this.createActionButton(
        "mdi:chevron-right",
        "Move " + title + " right",
        columnGroup,
        () => shift(1),
        col === lanes.length - 1,
      ),
      this.createActionButton(
        "mdi:close",
        "Remove " + title,
        columnGroup,
        () => {
          this.draft[this.profile] = removeColumn(lanes, col);
          this.renderBoard();
        },
        lanes.length === 1,
      ),
    );
    const list = document.createElement("div");
    list.className = "layout-list";

    lanes[col].forEach((_index, slot) => {
      list.append(this.createSectionItem(lanes, col, slot));
    });
    panel.append(header, list);
    return panel;
  }

  /** Create a draft section item and its movement controls. */
  private createSectionItem(lanes: Lanes, col: number, slot: number): HTMLElement {
    const index = lanes[col][slot];
    const item = document.createElement("div");
    item.className = "layout-item";
    identify(item, index);
    const top = document.createElement("div");
    top.className = "layout-item-top section-actions";
    const handle = iconElement("mdi:drag");
    handle.className = "layout-handle handle";
    handle.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "layout-item-title";
    const sectionName = this.sectionLabel(index);
    label.textContent = sectionName;
    top.append(handle, label);
    const controls = document.createElement("div");
    controls.className = "layout-item-controls";
    const sectionGroup = "section-" + index;
    controls.append(
      this.createActionButton(
        "mdi:chevron-left",
        "Move " + sectionName + " left",
        sectionGroup,
        () => this.moveDraftSection({ from: index, col: col - 1, slot: lanes[col - 1].length }),
        col === 0,
      ),
      this.createActionButton(
        "mdi:chevron-up",
        "Move " + sectionName + " up",
        sectionGroup,
        () => this.moveDraftSection({ from: index, col, slot: slot - 1 }),
        slot === 0,
      ),
      this.createActionButton(
        "mdi:chevron-down",
        "Move " + sectionName + " down",
        sectionGroup,
        () => this.moveDraftSection({ from: index, col, slot: slot + 1 }),
        slot === lanes[col].length - 1,
      ),
      this.createActionButton(
        "mdi:chevron-right",
        "Move " + sectionName + " right",
        sectionGroup,
        () => this.moveDraftSection({ from: index, col: col + 1, slot: lanes[col + 1].length }),
        col === lanes.length - 1,
      ),
    );
    item.append(top, controls);
    return item;
  }

  /**
   * Create a labeled action button with metadata for restoring focus.
   * Invoke its action only while the button is on the board, enabled and editing is allowed.
   */
  private createActionButton(
    icon: string,
    label: string,
    group: string,
    action: () => void,
    disabled = false,
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "layout-icon";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.dataset.focusGroup = group;
    button.dataset.action = icon;
    button.dataset.unavailable = String(disabled);
    button.disabled = disabled;
    button.append(iconElement(icon));
    button.onclick = () => {
      if (this.canInteract() && this.board.contains(button) && !button.disabled) action();
    };
    return button;
  }

  /** Return a section label from its heading, title, strategy or index. */
  private sectionLabel(index: number) {
    const section = this.target.view.sections?.[index];
    return (
      section?.cards?.find((card) => card.type === "heading" && card.heading)?.heading ||
      section?.title ||
      section?.strategy?.type ||
      "Section " + (index + 1)
    );
  }

  /** Move a section in the local draft and redraw the board if its position changed. */
  private moveDraftSection(move: SectionMove) {
    if (moveInColumns(this.lanes, move)) this.renderBoard();
  }
}
