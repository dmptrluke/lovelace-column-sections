export const profiles = ["desktop", "tablet", "mobile"] as const;
export type Profile = (typeof profiles)[number];
export type OrderKey = `${Profile}_order`;
export const limits: Record<Profile, number> = { desktop: 4, tablet: 2, mobile: 1 };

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
  title?: string;
  [key: string]: unknown;
}

export interface ViewChromeConfig {
  card?: unknown;
  [key: string]: unknown;
}

export interface ViewConfig {
  sections: SectionConfig[];
  column_layout?: ColumnLayoutConfig;
  max_columns?: number;
  path?: string;
  title?: string;
  header?: ViewChromeConfig;
  footer?: ViewChromeConfig;
  [key: string]: unknown;
}

export interface Placement {
  i: number;
  col: number;
  footer: boolean;
}

export type Lanes = number[][];
export type Draft = Record<Profile, Lanes>;
export interface SectionMove {
  from: number;
  col: number;
  slot: number;
}
export type ViewChange = (view: ViewConfig) => boolean | void;
