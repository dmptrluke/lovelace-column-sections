/**
 * Responsive layout resolution and editing for Column Sections.
 * Determines section placement for each screen profile and provides operations
 * for editing arrangements and applying them to view configuration.
 * Working arrangements identify sections by their configuration index. Applying a draft
 * updates column counts and placement metadata. Saving is the caller's responsibility.
 */
import { profiles, limits } from "./types";
import type {
  Profile,
  OrderKey,
  SectionConfig,
  ViewConfig,
  ResolvedLayout,
  Draft,
  Lanes,
  SectionMove,
} from "./types";

/** Coerce a configured count to an integer between 1 and max, defaulting to 1. */
const clampCount = (n: unknown, max: number) =>
  Math.max(1, Math.min(max, Math.floor(Number(n) || 1)));

/** Return the profile's column count, bounded by its limit and defaulting to max_columns or 3. */
export function profileCount(config: ViewConfig, profile: Profile): number {
  const defaultCount = Math.min(
    limits[profile],
    clampCount(config.max_columns || 3, limits.desktop),
  );
  return clampCount(
    config.column_layout?.profiles?.[profile]?.columns ?? defaultCount,
    limits[profile],
  );
}

/**
 * Choose a responsive profile by column capacity.
 * Desktop requires room for its configured columns, with a minimum of three.
 */
export function activeProfile(config: ViewConfig, capacity: number): Profile {
  if (capacity <= 1) return "mobile";
  if (capacity < Math.max(3, profileCount(config, "desktop"))) return "tablet";
  return "desktop";
}

function isFooter(section: SectionConfig): boolean {
  return section.column_layout?.region === "footer";
}

/**
 * Calculate ordered column and footer section indices without modifying the view.
 * Implicit placement uses the original section index, including preceding footer sections.
 */
export function resolveLayout(view: ViewConfig, profile: Profile): ResolvedLayout {
  const count = profileCount(view, profile);
  const columns: Lanes = Array.from({ length: count }, () => []);
  const footer: number[] = [];
  const orderKey: OrderKey = `${profile}_order`;
  const sections = view.sections || [];

  // Sort by profile order, falling back to the original index and using it to break ties.
  const ordered = sections
    .map((section, index) => {
      const order = section.column_layout?.[orderKey];
      return { index, order: typeof order === "number" && Number.isFinite(order) ? order : index };
    })
    .sort((a, b) => a.order - b.order || a.index - b.index);

  // Place sections in their configured region and column.
  for (const { index } of ordered) {
    const section = sections[index];
    if (isFooter(section)) {
      footer.push(index);
      continue;
    }
    const column = Number(section.column_layout?.[profile]);
    // Missing or invalid column assignments use the original index for round-robin placement.
    const destination =
      Number.isInteger(column) && column >= 1 && column <= count ? column - 1 : index % count;
    columns[destination].push(index);
  }
  return { columns, footer };
}

/** Create independent editable lanes for all profiles, excluding footer sections. */
export function createDraft(view: ViewConfig): Draft {
  return {
    desktop: resolveLayout(view, "desktop").columns,
    tablet: resolveLayout(view, "tablet").columns,
    mobile: resolveLayout(view, "mobile").columns,
  };
}

/**
 * Move a section within the supplied column arrangement in place, clamping its destination slot.
 * Assumes each section index occurs once. Return false without modifying the arrangement
 * if the move is invalid or would leave the section in its current position.
 */
export function moveInColumns(columns: Lanes, { from, col, slot }: SectionMove): boolean {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(col) ||
    col < 0 ||
    col >= columns.length ||
    !Number.isInteger(slot)
  )
    return false;
  const source = columns.find((lane) => lane.includes(from));
  if (!source) return false;
  const destination = columns[col];
  const previous = source.indexOf(from);
  // The requested slot refers to the destination after removing the moved section.
  const target = Math.max(0, Math.min(slot, destination.length - (source === destination ? 1 : 0)));
  if (source === destination && previous === target) return false;
  source.splice(previous, 1);
  destination.splice(target, 0, from);
  return true;
}

/**
 * Write one lane's placement metadata for a profile: one-based column, zero-based order.
 * Indices must refer to existing non-footer sections. Preserve all other settings.
 */
function writeColumnPlacement(
  sections: SectionConfig[],
  profile: Profile,
  col: number,
  indices: number[],
): void {
  const orderKey: OrderKey = `${profile}_order`;
  indices.forEach((index, order) => {
    const section = sections[index];
    section.column_layout = { ...section.column_layout, [profile]: col + 1, [orderKey]: order };
  });
}

/**
 * Move a section and write explicit placement for every non-footer section in that profile.
 * Return false without writing for invalid or unchanged moves.
 */
export function moveSection(view: ViewConfig, profile: Profile, move: SectionMove): boolean {
  const { columns } = resolveLayout(view, profile);
  if (!moveInColumns(columns, move)) return false;
  const sections = view.sections ?? [];
  columns.forEach((indices, col) => writeColumnPlacement(sections, profile, col, indices));
  return true;
}

/**
 * Return independent lanes with overflow in the last column, even if the count is unchanged.
 * Return the original lanes on invalid counts.
 */
export function changeColumnCount(columns: Lanes, profile: Profile, count: number): Lanes {
  if (!Number.isInteger(count) || count < 1 || count > limits[profile]) return columns;
  const next = columns.slice(0, count).map((lane) => lane.slice());
  while (next.length < count) next.push([]);
  next[count - 1].push(...columns.slice(count).flat());
  return next;
}

/**
 * Return new lanes with the removed column's sections merged into its left neighbour,
 * or prepended to the next column if removing the first. Return the original on invalid removal.
 */
export function removeColumn(columns: Lanes, index: number): Lanes {
  if (columns.length <= 1 || !Number.isInteger(index) || index < 0 || index >= columns.length)
    return columns;
  const next = columns.map((lane) => lane.slice());
  const removed = next.splice(index, 1)[0];
  if (index === 0) next[0].unshift(...removed);
  else next[index - 1].push(...removed);
  return next;
}

/** Check profile column limits and require each non-footer section exactly once per profile. */
export function validateDraft(sections: SectionConfig[], draft: Draft): boolean {
  const expected = sections.flatMap((section, index) => (isFooter(section) ? [] : [index]));
  return profiles.every((profile) => {
    const columns = draft[profile];
    if (!Array.isArray(columns) || columns.length < 1 || columns.length > limits[profile])
      return false;
    // Reject duplicate, missing or unexpected section indices.
    const remaining = new Set(expected);
    for (const lane of columns) {
      if (!Array.isArray(lane)) return false;
      for (const index of lane) {
        if (!remaining.delete(index)) return false;
      }
    }
    return remaining.size === 0;
  });
}

/**
 * Apply the draft's column counts and section placements to the view configuration in place.
 * Leave footer sections and unrelated settings untouched. Return true on success;
 * throw on an invalid draft before modifying the view.
 */
export function applyDraft(view: ViewConfig, draft: Draft): boolean {
  const sections = view.sections ?? [];
  if (!validateDraft(sections, draft)) throw Error("Invalid column arrangement");
  const nextProfiles = { ...view.column_layout?.profiles };
  view.column_layout = { ...view.column_layout, profiles: nextProfiles };
  for (const profile of profiles) {
    const columns = draft[profile];
    nextProfiles[profile] = { ...nextProfiles[profile], columns: columns.length };
    columns.forEach((indices, col) => writeColumnPlacement(sections, profile, col, indices));
  }
  return true;
}

/**
 * Append a shallow copy of the section with independent placement metadata.
 * Write placement only for the destination lane in each profile, leaving other lanes implicit
 * if they were implicit before. Return true, or throw on an invalid section or destination
 * before modifying the view.
 */
export function appendPlacedSection(
  view: ViewConfig,
  section: SectionConfig,
  profile: Profile,
  col: number,
): boolean {
  // Validate the new section and its destination.
  if (
    !section ||
    typeof section !== "object" ||
    Array.isArray(section) ||
    (!section.strategy && !Array.isArray(section.cards))
  )
    throw Error("Invalid new section");
  if (
    !profiles.includes(profile) ||
    !Number.isInteger(col) ||
    col < 0 ||
    col >= profileCount(view, profile)
  )
    throw Error("Destination column changed");

  // Capture existing placements before appending the new section.
  const draft = createDraft(view);
  const placement = { ...section.column_layout };
  delete placement.region;
  // Appending preserves existing section indices, including implicit column assignments.
  const sections = (view.sections ??= []);
  const index = sections.push({ ...section, column_layout: placement }) - 1;

  // Place the new section in the selected column and the first column of other profiles.
  for (const key of profiles) {
    const target = key === profile ? col : 0;
    const indices = draft[key][target];
    indices.push(index);
    writeColumnPlacement(sections, key, target, indices);
  }
  return true;
}

/**
 * Return the moved section's slot in the observed lane if it occurs exactly once and all
 * other indices match the expected order (which excludes the moved section), or null.
 */
export function validatedSlot(order: number[], expected: number[], from: number): number | null {
  const slot = order.indexOf(from);
  if (slot < 0 || order.lastIndexOf(from) !== slot || order.length !== expected.length + 1)
    return null;
  return expected.every((index, i) => order[i < slot ? i : i + 1] === index) ? slot : null;
}
