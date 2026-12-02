import { profiles, limits } from "./types";
import type {
  Profile,
  OrderKey,
  SectionConfig,
  ViewConfig,
  Placement,
  Draft,
  Lanes,
} from "./types";
export const getPlan = (
  sections: SectionConfig[],
  count: number,
  key: Profile = breakpoint(count),
): Placement[] =>
  sections.map((s, i) => {
    const placement = s?.column_layout || {};
    const n = Number(placement[key]);
    return {
      i,
      col: Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : i % count,
      footer: placement.region === "footer",
    };
  });
export const breakpoint = (count: number): Profile =>
  count === 1 ? "mobile" : count === 2 ? "tablet" : "desktop";
export const ordered = (
  sections: SectionConfig[],
  count: number,
  profile: Profile = breakpoint(count),
) => {
  const key: OrderKey = `${profile}_order`;
  return getPlan(sections, count, profile).sort((a, b) => {
    const x = sections[a.i].column_layout?.[key],
      y = sections[b.i].column_layout?.[key];
    return (
      (typeof x === "number" && Number.isFinite(x) ? x : a.i) -
        (typeof y === "number" && Number.isFinite(y) ? y : b.i) || a.i - b.i
    );
  });
};
export function moveSection(
  sections: SectionConfig[],
  from: number,
  col: number,
  slot: number,
  count: number,
  key: Profile = breakpoint(count),
) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(col) ||
    !Number.isInteger(slot) ||
    col < 0 ||
    col >= count ||
    !sections[from] ||
    sections[from].column_layout?.region === "footer"
  )
    return false;
  const orderKey: OrderKey = `${key}_order`;
  const plan = ordered(sections, count, key).filter((p) => !p.footer);
  const lists = Array.from({ length: count }, (_, i) =>
    plan.filter((p) => p.col === i).map((p) => p.i),
  );
  const previous = JSON.stringify(lists),
    source = lists.find((list) => list.includes(from));
  if (!source) return false;
  source.splice(source.indexOf(from), 1);
  lists[col].splice(Math.max(0, Math.min(slot, lists[col].length)), 0, from);
  if (previous === JSON.stringify(lists)) return false;
  lists.forEach((list, i) =>
    list.forEach((index, order) => {
      sections[index].column_layout = {
        ...sections[index].column_layout,
        [key]: i + 1,
        [orderKey]: order,
      };
    }),
  );
  return true;
}
const clampCount = (n: unknown, max: number) =>
  Math.max(1, Math.min(max, Math.floor(Number(n) || 1)));
export function profileCount(config: ViewConfig, profile: Profile) {
  const defaultCount = Math.min(limits[profile], clampCount(config.max_columns || 3, 4));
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
export function createDraft(config: ViewConfig): Draft {
  const result = {} as Draft;
  for (const profile of profiles) {
    const count = profileCount(config, profile);
    const plan = ordered(config.sections || [], count, profile);
    result[profile] = Array.from({ length: count }, (_, col) =>
      plan.filter((p) => !p.footer && p.col === col).map((p) => p.i),
    );
  }
  return result;
}
export function changeColumnCount(lanes: Lanes, count: number): Lanes {
  if (!Number.isInteger(count) || count < 1 || count > limits.desktop) return lanes;
  const next = lanes.map((l) => l.slice());
  while (next.length < count) next.push([]);
  while (next.length > count) {
    const last = next.pop();
    next[next.length - 1].push(...last!);
  }
  return next;
}
export function removeColumn(lanes: Lanes, index: number): Lanes {
  if (lanes.length <= 1 || !Number.isInteger(index) || index < 0 || index >= lanes.length)
    return lanes;
  const next = lanes.map((l) => l.slice()),
    removed = next.splice(index, 1)[0];
  if (index === 0) next[0].unshift(...removed);
  else next[index - 1].push(...removed);
  return next;
}
export function draftMove(lanes: Lanes, index: number, col: number, slot: number) {
  if (!Number.isInteger(col) || col < 0 || col >= lanes.length || !Number.isInteger(slot))
    return false;
  const source = lanes.find((l) => l.includes(index));
  if (!source) return false;
  const before = JSON.stringify(lanes);
  source.splice(source.indexOf(index), 1);
  lanes[col].splice(Math.max(0, Math.min(slot, lanes[col].length)), 0, index);
  return before !== JSON.stringify(lanes);
}
export function validateDraft(sections: SectionConfig[], draft: Draft) {
  const expected = sections
    .map((s, i) => (s.column_layout?.region === "footer" ? null : i))
    .filter((i) => i !== null)
    .join();
  return profiles.every(
    (p) =>
      Array.isArray(draft[p]) &&
      draft[p].length >= 1 &&
      draft[p].length <= limits[p] &&
      draft[p].every(Array.isArray) &&
      draft[p]
        .flat()
        .slice()
        .sort((a, b) => a - b)
        .join() === expected &&
      draft[p].flat().every(Number.isInteger),
  );
}
export function applyDraft(view: ViewConfig, draft: Draft) {
  if (!validateDraft(view.sections, draft)) throw Error("Invalid column arrangement");
  const nextProfiles = { ...view.column_layout?.profiles };
  view.column_layout = { ...view.column_layout, profiles: nextProfiles };
  for (const key of profiles) {
    nextProfiles[key] = { ...nextProfiles[key], columns: draft[key].length };
    draft[key].forEach((lane, col) =>
      lane.forEach((i, order) => {
        view.sections[i].column_layout = {
          ...view.sections[i].column_layout,
          [key]: col + 1,
          [key + "_order"]: order,
        };
      }),
    );
  }
  return true;
}
export function appendPlacedSection(
  view: ViewConfig,
  section: SectionConfig,
  profile: Profile,
  col: number,
) {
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
  const placement = { ...section.column_layout };
  delete placement.region;
  for (const key of profiles) {
    const count = profileCount(view, key),
      target = key === profile ? col : 0;
    const peers = ordered(view.sections, count, key).filter((p) => !p.footer && p.col === target);
    peers.forEach((p, i) => {
      view.sections[p.i].column_layout = {
        ...view.sections[p.i].column_layout,
        [key]: target + 1,
        [key + "_order"]: i,
      };
    });
    placement[key] = target + 1;
    placement[`${key}_order` as OrderKey] = peers.length;
  }
  const next = { ...section, column_layout: placement };
  const footer = view.sections.findIndex((s) => s.column_layout?.region === "footer");
  view.sections.splice(footer < 0 ? view.sections.length : footer, 0, next);
  return true;
}
export function validatedSlot(order: number[], expected: number[], from: number): number | null {
  const slot = order.indexOf(from);
  return slot < 0 ||
    order.lastIndexOf(from) !== slot ||
    JSON.stringify(order.filter((i) => i !== from)) !== JSON.stringify(expected)
    ? null
    : slot;
}

export function sectionIndex(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const index = Number(value);
  return Number.isSafeInteger(index) && index >= 0 ? index : null;
}
