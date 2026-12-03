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
  footer: boolean;
  editor: NativeElement | null;
}

export interface SectionHost {
  config?: ViewConfig;
  _sections: unknown[];
  _path?: ConfigPath;
}

export interface SaveHost extends SectionHost {
  readonly isConnected: boolean;
  connection: number;
  _edit: boolean;
  _path: ConfigPath | undefined;
  _lovelace: LovelaceContext | undefined;
  saving: boolean;
  notice: Pick<HTMLElement, "textContent">;
  schedule(): void;
}

export interface NativeHost {
  readonly isConnected: boolean;
  connection: number;
  _hass: HassContext | undefined;
  _lovelace: LovelaceContext | undefined;
  _path: ConfigPath | undefined;
  nativeFailures: Map<NativeTag, string>;
  schedule(): void;
}

export interface AdapterHost extends SaveHost, NativeHost, Pick<EventTarget, "dispatchEvent"> {
  nativeSubscription: (() => void) | undefined;
}

/**
 * Save target and dashboard references captured from Home Assistant.
 * captureSaveContext also clones the view for later change detection.
 */
export interface SaveContext {
  connection: number;
  viewPath: string | undefined;
  dashboardPath: string | null | undefined;
  saveFunction: (config: DashboardConfig) => unknown;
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
