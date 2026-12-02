import type { SectionConfig } from "../src/types";
const example: SectionConfig[] = [
  { column_layout: { desktop: 1, tablet: 1, mobile: 1 } },
  { column_layout: { desktop: 1, tablet: 1, mobile: 1 } },
  { column_layout: { desktop: 2, tablet: 2, mobile: 1 } },
  { column_layout: { desktop: 3, tablet: 2, mobile: 1 } },
  { column_layout: { region: "footer" } },
];
export const sample = (): SectionConfig[] => structuredClone(example);
