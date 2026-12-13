// Holds the in-memory data and persists it through the Rust storage commands.
// Only the main window uses this module: it is the single writer of the data file.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { EV, type ProjectsPayload } from "./bridge.ts";
import type { FxSettings } from "./fx/sounds.ts";
import { activeProjects, type AppData, emptyData, localDate, openTasksFor, parseData, pruneLooseDone } from "./model.ts";

export type LoadResult =
  | { status: "ok"; data: string | null }
  | { status: "unreadable"; reason: string; path: string; backups: string[] };

export let data: AppData = emptyData();
let available = false;

type Listener = (message: string) => void;
let onSaveError: Listener = () => {};
export function setSaveErrorHandler(fn: Listener) {
  onSaveError = fn;
}

/** Loads from disk. On success `data` is replaced. */
export async function load(): Promise<LoadResult> {
  const result = await invoke<LoadResult>("load_data");
  accept(result);
  return result;
}

export async function restoreBackup(name: string): Promise<LoadResult> {
  const result = await invoke<LoadResult>("restore_backup", { name });
  accept(result);
  return result;
}

function accept(result: LoadResult) {
  available = result.status === "ok";
  if (result.status === "ok") {
    data = parseData(result.data);
    // Saved with the next change; nothing shows these tasks any more anyway.
    pruneLooseDone(data);
  }
  publishProjects();
}

export function dataFolder(): Promise<string> {
  return invoke<string>("data_folder");
}

/** Reward settings taken from the user's settings. */
export function fxFromSettings(): FxSettings {
  const s = data.settings;
  return { animations: s.animationsOn, sound: s.soundOn, volume: s.volume };
}

function captureTasks(): ProjectsPayload["tasks"] {
  const ids = [null, ...activeProjects(data).map((p) => p.id)];
  return ids.flatMap((id) => openTasksFor(data, id).map((t) => ({ id: t.id, projectId: t.projectId, text: t.text, big: t.big })));
}

/** Sends the project list to the quick capture window. */
export function publishProjects(): void {
  const payload: ProjectsPayload = {
    available,
    fx: fxFromSettings(),
    theme: data.settings.theme,
    projects: available ? activeProjects(data).map(({ id, name, color }) => ({ id, name, color })) : [],
    lastProjectId: data.settings.lastProjectId,
    tasks: available ? captureTasks() : [],
  };
  void emit(EV.projects, payload);
}

// Saves are serialised: at most one write in flight, and the latest state always wins.
let saving: Promise<void> | null = null;
let pending = false;

export function save(): void {
  pending = true;
  if (!saving) saving = flush();
  publishProjects();
}

async function flush() {
  while (pending) {
    pending = false;
    try {
      await invoke("save_data", { json: JSON.stringify(data), today: localDate() });
    } catch (e) {
      onSaveError(String(e));
    }
  }
  saving = null;
}

/** Resolves once every change so far is on disk. */
export async function saved(): Promise<void> {
  while (saving) await saving;
}
