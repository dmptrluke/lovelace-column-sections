import type { ViewConfig } from "./types";
import type { NativeTag } from "./native-components";

// Structural contracts for the Home Assistant frontend integration.
export type ConfigPath = (string | number)[];
export type DashboardConfig = Record<string, unknown>;

export interface HassContext {
  localize?: (key: string) => string | undefined;
}

export interface LovelaceContext {
  config?: DashboardConfig;
  editMode?: boolean;
  urlPath?: string | null;
  saveConfig?: (config: DashboardConfig) => unknown;
  showToast?: (toast: { message: string; duration: number }) => void;
}

export interface NativeElement extends HTMLElement {
  hass?: HassContext;
  lovelace?: LovelaceContext;
  path?: ConfigPath;
  config?: unknown;
  badges?: HTMLElement[];
  isStrategy?: boolean;
  updateComplete?: PromiseLike<unknown>;
  _createSection?: () => void;
}

export interface SectionWrapper {
  node: HTMLDivElement;
  section: HTMLElement;
  index: number;
  col: number;
  footer: boolean;
  editor: NativeElement | null;
  controls: HTMLDivElement | null;
  select: HTMLSelectElement | null;
  fallback: HTMLButtonElement | null;
  sig: string | null;
  handle: HTMLElement | null;
  oldTouch: string;
  oldCursor: string;
  oldHidden: boolean;
  key: ((event: KeyboardEvent) => void) | null;
}

export interface SectionHost {
  config?: ViewConfig;
  _sections: unknown[];
  sectionsReceived: boolean;
  sectionWaitExpired: boolean;
  _path?: ConfigPath;
}

export interface SaveHost extends SectionHost {
  readonly isConnected: boolean;
  _edit: boolean;
  _path: ConfigPath | undefined;
  _lovelace: LovelaceContext | undefined;
  saving: boolean;
  notice: Pick<HTMLElement, "textContent">;
  schedule(): void;
}

export interface AdapterHost extends SaveHost, Pick<EventTarget, "dispatchEvent"> {
  _hass: HassContext | undefined;
  _badges: HTMLElement[];
  _wrappers: Map<HTMLElement, SectionWrapper>;
  header: NativeElement | null;
  nativeFooter: NativeElement | null;
  sectionTimer: ReturnType<typeof setTimeout> | undefined;
  nativeSubscription: (() => void) | undefined;
  nativeFailures: Map<NativeTag, string>;
  nativeCreateReady: boolean;
  nativeCreateError: string;
  place(parent: HTMLElement, node: HTMLElement, index: number): void;
  step(wrapper: SectionWrapper, delta: number): void;
  count(): number;
  moveColumn(index: number, col: number, count: number): Promise<boolean>;
}

export interface SaveContext {
  path: ConfigPath;
  view: ViewConfig;
  config: DashboardConfig;
  lovelace: LovelaceContext;
  save: (config: DashboardConfig) => unknown;
}

export interface CreateSectionDialog {
  dialogTag: "hui-dialog-create-section";
  dialogImport: () => unknown;
  dialogParams: { lovelace: LovelaceContext; containerPath: ConfigPath };
}
