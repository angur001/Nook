// Messages between the main window (which owns the data and is the only writer)
// and the quick capture window.

export const EV = {
  /** main → capture: the project list, sent after every save and on request. */
  projects: "nook://projects",
  /** capture → main: capture page loaded, please send the project list. */
  captureReady: "nook://capture-ready",
  /** capture → main: add a checkpoint or task. */
  captureAdd: "nook://capture-add",
  /** capture → main: tick an open task listed in the capture window. */
  captureComplete: "nook://capture-complete",
  /** main → capture: result of a captureAdd or captureComplete. */
  captureResult: "nook://capture-result",
  /** Rust → capture: the window was just shown. */
  captureShown: "nook://capture-shown",
  /** Rust → main: tray "Quit" chosen; finish saving, then call quit_app. */
  quit: "nook://quit",
} as const;

import type { FxSettings } from "./fx/sounds.ts";
import type { Theme } from "./model.ts";

export interface ProjectsPayload {
  /** False when the data file could not be read; capture then cannot save. */
  available: boolean;
  /** Sound and animation settings, so the capture window plays the checkpoint chime. */
  fx: FxSettings;
  theme: Theme;
  projects: { id: string; name: string; color: string }[];
  /** Open tasks of the active projects plus the loose ones, in the user's order. */
  tasks: { id: string; projectId: string | null; text: string; big: boolean }[];
  lastProjectId: string | null;
}

export type CaptureAdd =
  | { requestId: string; projectId: string; kind: "checkpoint"; whereIAm: string; nextStep: string }
  /** projectId null: a loose task, straight into Today. */
  | { requestId: string; projectId: string | null; kind: "task"; text: string };

export interface CaptureComplete {
  requestId: string;
  taskId: string;
}

export interface CaptureResult {
  requestId: string;
  ok: boolean;
  error?: string;
  /** For a captureComplete: the combo step and whether it earned its reward (the capture window plays the pop). */
  step?: number;
  rewarded?: boolean;
}
