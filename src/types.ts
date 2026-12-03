// Layout and configuration types shared by the dashboard view and layout editor.

export const profiles = ["desktop", "tablet", "mobile"] as const;
export type Profile = (typeof profiles)[number];
export type OrderKey = `${Profile}_order`;
export const limits: Record<Profile, number> = { desktop: 4, tablet: 2, mobile: 1 };

/**
 * Configured placement per profile: one-based column numbers and numeric section order.
 * Layout edits write zero-based order within each column; footer sections have their own ordering.
 */
export interface SectionPlacement extends Partial<Record<Profile | OrderKey, number>> {
  region?: string;
  [key: string]: unknown;
}

export interface CardConfig {
  type?: string;
  heading?: string;
  [key: string]: unknown;
}

export interface SectionConfig {
  column_layout?: SectionPlacement;
  column_span?: number;
  cards?: CardConfig[];
  strategy?: { type?: string; [key: string]: unknown };
  title?: string;
  [key: string]: unknown;
}

export interface ColumnLayoutConfig {
  profiles?: Partial<Record<Profile, { columns?: number; [key: string]: unknown }>>;
  section_gap?: number;
  [key: string]: unknown;
}

export interface ViewChromeConfig {
  card?: unknown;
  [key: string]: unknown;
}

export interface ViewConfig {
  sections?: SectionConfig[];
  column_layout?: ColumnLayoutConfig;
  max_columns?: number;
  path?: string;
  title?: string;
  header?: ViewChromeConfig;
  footer?: ViewChromeConfig;
  [key: string]: unknown;
}

/** Columns in display order, each containing zero-based indices into the view's sections. */
export type Lanes = number[][];
/** Calculated column and full-width footer arrangements, both using section indices. */
export interface ResolvedLayout {
  columns: Lanes;
  footer: number[];
}
/** Editable column arrangements for every profile, excluding footer sections. */
export type Draft = Record<Profile, Lanes>;
/** Move a section by configuration index to a zero-based column and post-removal slot. */
export interface SectionMove {
  from: number;
  col: number;
  slot: number;
}
/** Modify a view configuration. Returning false tells the save adapter to skip persistence. */
export type ViewChange = (view: ViewConfig) => boolean | void;
