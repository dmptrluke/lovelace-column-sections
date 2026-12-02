import * as HA from "./ha-adapter";
import { createDraft, changeColumnCount, applyDraft, moveInColumns, removeColumn } from "./layout";
import { profiles, limits } from "./types";
import type { Composition } from "./column-sections";
import { requiredElement, iconElement } from "./dom";
export function openLayout(this: Composition) {
  if (
    !this.config ||
    !this._edit ||
    this.saving ||
    this.layoutSaving ||
    this.drag ||
    this.layoutDraft
  )
    return;
  this.layoutDraft = createDraft(this.config);
  this.layoutProfile = this.profile();
  this.layoutSnapshot = JSON.stringify({
    sections: this.config.sections,
    column_layout: this.config.column_layout,
    max_columns: this.config.max_columns,
  });
  this.layoutOriginal = JSON.stringify(this.layoutDraft);
  const dialog = document.createElement("dialog");
  dialog.className = "layout-dialog";
  dialog.setAttribute("aria-labelledby", "column-layout-title");
  dialog.innerHTML =
    '<div class="layout-head"><h2 id="column-layout-title">Column layout</h2><button type="button" class="layout-icon layout-close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button></div><div class="layout-body"><div class="layout-tabs" role="group" aria-label="Responsive layout"></div><div class="layout-summary"><span class="layout-hint"></span><label class="layout-count">Columns <select aria-label="Column count"></select></label></div><div class="layout-board"></div><div class="layout-hint">Drag sections between columns or use the arrow controls. Removing a column keeps all of its sections.</div><div class="layout-error" role="alert"></div><details class="compat-report"><summary>Frontend compatibility</summary><dl></dl><div class="compat-actions"><button type="button" class="layout-action compat-retry">Retry native loading</button><button type="button" class="layout-action compat-copy">Copy diagnostics</button></div><div class="compat-feedback" role="status"></div></details></div><div class="layout-actions"><button type="button" class="layout-action layout-cancel">Cancel</button><button type="button" class="layout-action primary layout-save">Save</button></div>';
  this.layoutDialog = dialog;
  this.root.append(dialog);
  requiredElement<HTMLButtonElement>(dialog, ".layout-close").onclick = () => this.closeLayout();
  requiredElement<HTMLButtonElement>(dialog, ".layout-cancel").onclick = () => this.closeLayout();
  requiredElement<HTMLButtonElement>(dialog, ".layout-save").onclick = () => this.saveLayout();
  requiredElement<HTMLButtonElement>(dialog, ".compat-retry").onclick = () => HA.retryNative(this);
  requiredElement<HTMLButtonElement>(dialog, ".compat-copy").onclick = async () => {
    const feedback = requiredElement(dialog, ".compat-feedback");
    try {
      await navigator.clipboard.writeText(JSON.stringify(HA.capabilities(this), null, 2));
      feedback.textContent = "Diagnostics copied.";
    } catch (e) {
      feedback.textContent = "Clipboard unavailable.";
      console.info("Column Sections compatibility", HA.capabilities(this));
    }
  };
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    this.closeLayout();
  });
  const count = requiredElement<HTMLSelectElement>(dialog, ".layout-count select");
  count.onchange = () => {
    if (!this.layoutDraft || this.layoutDialog !== dialog || this.layoutDrag || this.layoutSaving)
      return;
    this.layoutDraft[this.layoutProfile] = changeColumnCount(
      this.layoutDraft[this.layoutProfile],
      this.layoutProfile,
      Number(count.value),
    );
    this.renderLayout();
  };
  this.renderLayout();
  dialog.showModal();
}
export function closeLayout(this: Composition, force = false) {
  if (this.layoutSaving && !force) return;
  const dialog = this.layoutDialog;
  this.layoutDraft = null;
  this.draftSort.clear();
  this.layoutDialog = null;
  if (dialog) {
    if (dialog.open) dialog.close();
    dialog.remove();
  }
}
export async function saveLayout(this: Composition) {
  if (!this.layoutDraft || !this.layoutDialog || this.layoutDrag || this.layoutSaving) return;
  const dialog = this.layoutDialog,
    draft = structuredClone(this.layoutDraft),
    snapshot = this.layoutSnapshot;
  if (JSON.stringify(draft) === this.layoutOriginal) {
    this.closeLayout();
    return;
  }
  this.layoutSaving = true;
  requiredElement<HTMLButtonElement>(dialog, ".layout-save").disabled = true;
  const ok = await this.save((v) => {
    if (
      JSON.stringify({
        sections: v.sections,
        column_layout: v.column_layout,
        max_columns: v.max_columns,
      }) !== snapshot
    )
      throw Error("Dashboard changed; close and reopen the layout editor.");
    return applyDraft(v, draft);
  });
  this.layoutSaving = false;
  if (ok) this.closeLayout();
  else if (this.layoutDialog === dialog) {
    requiredElement(dialog, ".layout-error").textContent =
      this.notice.textContent || "Could not save layout.";
    requiredElement<HTMLButtonElement>(dialog, ".layout-save").disabled = false;
  }
}
export function layoutButton(
  this: Composition,
  icon: string,
  label: string,
  action: () => void,
  disabled = false,
) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "layout-icon";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.disabled = disabled;
  const i = iconElement(icon);
  b.append(i);
  b.onclick = () => {
    if (!this.layoutDrag && !this.layoutSaving) action();
  };
  return b;
}
export function layoutMove(this: Composition, index: number, col: number, slot: number) {
  if (
    this.layoutDraft &&
    moveInColumns(this.layoutDraft[this.layoutProfile], { from: index, col, slot })
  )
    this.renderLayout();
}
export function layoutLabel(this: Composition, index: number) {
  const s = this.config.sections[index];
  const heading = s?.cards?.find((c) => c.type === "heading" && c.heading)?.heading;
  return heading || s?.title || s?.strategy?.type || "Section " + (index + 1);
}
export function renderLayout(this: Composition) {
  if (!this.layoutDraft || !this.layoutDialog || this.layoutDrag) return;
  const dialog = this.layoutDialog,
    p = this.layoutProfile,
    draft = this.layoutDraft,
    lanes = draft[p],
    tabs = requiredElement(dialog, ".layout-tabs"),
    board = requiredElement<HTMLElement>(dialog, ".layout-board"),
    count = requiredElement<HTMLSelectElement>(dialog, ".layout-count select");
  tabs.replaceChildren();
  for (const profile of profiles) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = profile[0].toUpperCase() + profile.slice(1);
    b.setAttribute("aria-pressed", String(p === profile));
    b.onclick = () => {
      if (!this.layoutDrag && !this.layoutSaving) {
        this.layoutProfile = profile;
        this.renderLayout();
      }
    };
    tabs.append(b);
  }
  count.replaceChildren(
    ...Array.from({ length: limits[p] }, (_, i) => new Option(String(i + 1), String(i + 1))),
  );
  count.value = String(lanes.length);
  count.disabled = limits[p] === 1;
  requiredElement(dialog, ".layout-hint").textContent =
    p === "mobile"
      ? "Single-column reading order"
      : p === "tablet"
        ? "Medium-width layout"
        : "Wide-screen layout";
  board.style.setProperty("--draft-count", String(lanes.length));
  this.draftSort.clear();
  board.replaceChildren();
  lanes.forEach((lane, col) => {
    const panel = document.createElement("div");
    panel.className = "layout-lane";
    const header = document.createElement("div");
    header.className = "layout-lane-head";
    const name = document.createElement("span");
    name.textContent = "Column " + (col + 1);
    header.append(name);
    const shift = (delta: number) => {
      if (
        this.layoutDraft !== draft ||
        this.layoutProfile !== p ||
        col + delta < 0 ||
        col + delta >= lanes.length
      )
        return;
      const next = draft[p];
      [next[col], next[col + delta]] = [next[col + delta], next[col]];
      this.renderLayout();
    };
    header.append(
      this.layoutButton("mdi:chevron-left", "Move column left", () => shift(-1), col === 0),
      this.layoutButton(
        "mdi:chevron-right",
        "Move column right",
        () => shift(1),
        col === lanes.length - 1,
      ),
      this.layoutButton(
        "mdi:close",
        "Remove column",
        () => {
          if (this.layoutDraft !== draft || this.layoutProfile !== p) return;
          draft[p] = removeColumn(lanes, col);
          this.renderLayout();
        },
        lanes.length === 1,
      ),
    );
    const list = document.createElement("div");
    list.className = "layout-list";
    const sort = this.draftSort.attach(list, col);
    this.draftSort.enable(sort, true);
    lane.forEach((index, slot) => {
      const item = document.createElement("div");
      item.className = "layout-item";
      item.dataset.index = String(index);
      HA.itemData(item, index);
      const top = document.createElement("div");
      top.className = "layout-item-top";
      const handle = iconElement("mdi:drag");
      handle.className = "layout-handle";
      handle.setAttribute("aria-hidden", "true");
      handle.hidden = !HA.available(this, "ha-sortable");
      const title = document.createElement("span");
      title.className = "layout-item-title";
      title.textContent = this.layoutLabel(index);
      top.append(handle, title);
      const controls = document.createElement("div");
      controls.className = "layout-item-controls";
      controls.append(
        this.layoutButton(
          "mdi:chevron-left",
          "Move section left",
          () => this.layoutMove(index, col - 1, lanes[col - 1].length),
          col === 0,
        ),
        this.layoutButton(
          "mdi:chevron-up",
          "Move section up",
          () => this.layoutMove(index, col, slot - 1),
          slot === 0,
        ),
        this.layoutButton(
          "mdi:chevron-down",
          "Move section down",
          () => this.layoutMove(index, col, slot + 1),
          slot === lane.length - 1,
        ),
        this.layoutButton(
          "mdi:chevron-right",
          "Move section right",
          () => this.layoutMove(index, col + 1, lanes[col + 1].length),
          col === lanes.length - 1,
        ),
      );
      item.append(top, controls);
      list.append(item);
    });
    panel.append(header, sort);
    board.append(panel);
  });
  this.refreshCompatibility();
}
export function refreshCompatibility(this: Composition) {
  const d = this.layoutDialog;
  if (!d) return;
  const report = HA.capabilities(this),
    dl = requiredElement(d, ".compat-report dl");
  const rows: [string, { state: string; detail: string }][] = [
    ["Native component loading", report.loader],
    ["Section elements", report.sections],
    ["Header", report.components["hui-view-header"]],
    ["Footer", report.components["hui-view-footer"]],
    ["Section editor", report.components["hui-section-edit-mode"]],
    ["Native sortable", report.components["ha-sortable"]],
    ["Native Add section", report.sectionCreation],
    ["Configuration persistence", report.persistence],
  ];
  dl.replaceChildren();
  for (const [name, cap] of rows) {
    const label = document.createElement("dt"),
      value = document.createElement("dd");
    label.textContent = name;
    value.textContent =
      cap.state === "ready" ? "Available" : cap.state[0].toUpperCase() + cap.state.slice(1);
    value.dataset.state = cap.state;
    dl.append(label, value);
    if (cap.state !== "ready") {
      const detail = document.createElement("dd");
      detail.className = "compat-detail";
      detail.textContent = cap.detail;
      dl.append(detail);
    }
  }
  requiredElement<HTMLButtonElement>(d, ".compat-retry").disabled =
    report.loader.state === "loading" ||
    (report.loader.state === "ready" &&
      !this.nativeCreateError &&
      Object.values(report.components).every((component) => component.state === "ready"));
  requiredElement<HTMLButtonElement>(d, ".layout-save").disabled =
    !!this.layoutSaving ||
    report.sections.state !== "ready" ||
    report.persistence.state !== "ready";
  for (const handle of d.querySelectorAll<HTMLElement>(".layout-handle"))
    handle.hidden = report.components["ha-sortable"].state !== "ready";
  if (!this.layoutDrag)
    for (const sort of this.draftSort.lists.keys()) this.draftSort.enable(sort, !this.layoutSaving);
}
