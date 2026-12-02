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

const clampCount = (n: unknown, max: number) =>
  Math.max(1, Math.min(max, Math.floor(Number(n) || 1)));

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

export function activeProfile(config: ViewConfig, capacity: number): Profile {
  if (capacity <= 1) return "mobile";
  if (capacity < Math.max(3, profileCount(config, "desktop"))) return "tablet";
  return "desktop";
}

function isFooter(section: SectionConfig): boolean {
  return section.column_layout?.region === "footer";
}

export function resolveLayout(view: ViewConfig, profile: Profile): ResolvedLayout {
  const count = profileCount(view, profile);
  const columns: Lanes = Array.from({ length: count }, () => []);
  const footer: number[] = [];
  const orderKey: OrderKey = `${profile}_order`;
  const sections = view.sections || [];
  const ordered = sections
    .map((section, index) => {
      const order = section.column_layout?.[orderKey];
      return { index, order: typeof order === "number" && Number.isFinite(order) ? order : index };
    })
    .sort((a, b) => a.order - b.order || a.index - b.index);

  for (const { index } of ordered) {
    const section = sections[index];
    if (isFooter(section)) {
      footer.push(index);
      continue;
    }
    const column = Number(section.column_layout?.[profile]);
    const destination =
      Number.isInteger(column) && column >= 1 && column <= count ? column - 1 : index % count;
    columns[destination].push(index);
  }
  return { columns, footer };
}

export function createDraft(view: ViewConfig): Draft {
  return {
    desktop: resolveLayout(view, "desktop").columns,
    tablet: resolveLayout(view, "tablet").columns,
    mobile: resolveLayout(view, "mobile").columns,
  };
}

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

function writeColumn(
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

export function moveSection(view: ViewConfig, profile: Profile, move: SectionMove): boolean {
  const { columns } = resolveLayout(view, profile);
  if (!moveInColumns(columns, move)) return false;
  columns.forEach((indices, col) => writeColumn(view.sections, profile, col, indices));
  return true;
}

export function changeColumnCount(columns: Lanes, profile: Profile, count: number): Lanes {
  if (!Number.isInteger(count) || count < 1 || count > limits[profile]) return columns;
  const next = columns.slice(0, count).map((lane) => lane.slice());
  while (next.length < count) next.push([]);
  next[count - 1].push(...columns.slice(count).flat());
  return next;
}

export function removeColumn(columns: Lanes, index: number): Lanes {
  if (columns.length <= 1 || !Number.isInteger(index) || index < 0 || index >= columns.length)
    return columns;
  const next = columns.map((lane) => lane.slice());
  const removed = next.splice(index, 1)[0];
  if (index === 0) next[0].unshift(...removed);
  else next[index - 1].push(...removed);
  return next;
}

export function validateDraft(sections: SectionConfig[], draft: Draft): boolean {
  const expected = sections.flatMap((section, index) => (isFooter(section) ? [] : [index]));
  return profiles.every((profile) => {
    const columns = draft[profile];
    if (!Array.isArray(columns) || columns.length < 1 || columns.length > limits[profile])
      return false;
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

export function applyDraft(view: ViewConfig, draft: Draft): boolean {
  if (!validateDraft(view.sections, draft)) throw Error("Invalid column arrangement");
  const nextProfiles = { ...view.column_layout?.profiles };
  view.column_layout = { ...view.column_layout, profiles: nextProfiles };
  for (const profile of profiles) {
    const columns = draft[profile];
    nextProfiles[profile] = { ...nextProfiles[profile], columns: columns.length };
    columns.forEach((indices, col) => writeColumn(view.sections, profile, col, indices));
  }
  return true;
}

export function appendPlacedSection(
  view: ViewConfig,
  section: SectionConfig,
  profile: Profile,
  col: number,
): boolean {
  if (
    !section ||
    typeof section !== "object" ||
    Array.isArray(section) ||
    (!section.strategy && !Array.isArray(section.cards))
  )
    throw Error("Invalid new section");
  if ((Number(section.column_span) || 1) > 1)
    throw Error(
      "Column Sections does not support multi-column spanning; reduce the section width to one column before adding it.",
    );
  if (
    !profiles.includes(profile) ||
    !Number.isInteger(col) ||
    col < 0 ||
    col >= profileCount(view, profile)
  )
    throw Error("Destination column changed");

  const draft = createDraft(view);
  const placement = { ...section.column_layout };
  delete placement.region;
  // Appending preserves existing section indices, including implicit column assignments.
  const index = view.sections.push({ ...section, column_layout: placement }) - 1;
  for (const key of profiles) {
    const target = key === profile ? col : 0;
    const indices = draft[key][target];
    indices.push(index);
    writeColumn(view.sections, key, target, indices);
  }
  return true;
}

export function validatedSlot(order: number[], expected: number[], from: number): number | null {
  const slot = order.indexOf(from);
  if (slot < 0 || order.lastIndexOf(from) !== slot || order.length !== expected.length + 1)
    return null;
  return expected.every((index, i) => order[i < slot ? i : i + 1] === index) ? slot : null;
}

export function sectionIndex(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const index = Number(value);
  return Number.isSafeInteger(index) && index >= 0 ? index : null;
}
