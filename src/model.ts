// Nook data model. Pure functions only (no DOM, no Tauri) so they can be unit tested.
// Functions mutate the AppData they are given; the caller persists afterwards.

/** 2: tasks gained `big` and `rewardedOn` (rewards update). parseData migrates 1 → 2. */
export const SCHEMA_VERSION = 2;

/** Soft project colours. The first four are the app accents. */
export const PROJECT_COLORS = [
  "#A85A3C", // terracotta
  "#8FA583", // sage
  "#E3B566", // honey
  "#D4A0A0", // dusty rose
  "#9DB0BC", // misty blue
  "#B9A6C4", // lavender
] as const;

export interface Checkpoint {
  id: string;
  /** When it was saved (ms since epoch). */
  at: number;
  whereIAm: string;
  nextStep: string;
  /** Set when the latest checkpoint was edited to fix a typo. */
  editedAt?: number;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  createdAt: number;
  /** Last time a checkpoint or task changed. Drives "updated 2 h ago". */
  updatedAt: number;
  /** Oldest first. Never rewritten, except to edit the latest one. */
  checkpoints: Checkpoint[];
}

export interface Task {
  id: string;
  /** null for a loose task: no project, lives only in Today. */
  projectId: string | null;
  text: string;
  done: boolean;
  doneAt: number | null;
  today: boolean;
  createdAt: number;
  /** Big tasks are completed by holding the checkbox, and get a weightier reward. */
  big: boolean;
  /** Local date (YYYY-MM-DD) the task last earned its sound and surprise roll: once a day. */
  rewardedOn: string | null;
  /** Local date the dog last ate this task's treat: no second treat that day. Absent in older files. */
  fedOn?: string | null;
}

export interface Settings {
  soundOn: boolean;
  volume: number;
  animationsOn: boolean;
  reminderOn: boolean;
  reminderTime: string;
  startAtLogin: boolean;
  /** Quick capture shortcut chosen by the user; null means DEFAULT_SHORTCUT. */
  shortcut: string | null;
  lastProjectId: string | null;
  /** The book open on the Projects shelf (additive field: older files simply lack it). */
  shelfProjectId: string | null;
  theme: Theme;
  /** The sleeping dog at the bottom of the main window. */
  showDog: boolean;
  /** The dog sometimes does a trick when a task is completed. */
  surprisesOn: boolean;
}

export type Theme = "system" | "light" | "dark";

export const DEFAULT_SHORTCUT = "Ctrl+Alt+N";

export function effectiveShortcut(s: Settings): string {
  return s.shortcut ?? DEFAULT_SHORTCUT;
}

export interface AppData {
  schemaVersion: number;
  /** Display order. Archived projects keep their slot. */
  projects: Project[];
  /** Display order within each project. */
  tasks: Task[];
  settings: Settings;
  /** Local date of the last "Today cleared" celebration (kept for reference; it can now play several times a day). */
  celebratedOn: string | null;
  /** Local date of the last daily reminder: at most one a day. */
  remindedOn: string | null;
  /** Uneaten treats in the basket, oldest first. They stay until the dog eats them (additive field). */
  treats: Treat[];
}

export interface Treat {
  /** The task that earned it (which may be deleted since). */
  id: string;
  /** From a big task. */
  golden: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  soundOn: true,
  volume: 0.6,
  animationsOn: true,
  reminderOn: false,
  reminderTime: "18:00",
  startAtLogin: false,
  shortcut: null,
  lastProjectId: null,
  shelfProjectId: null,
  theme: "system",
  showDog: true,
  surprisesOn: true,
};

export function emptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    projects: [],
    tasks: [],
    settings: { ...DEFAULT_SETTINGS },
    celebratedOn: null,
    remindedOn: null,
    treats: [],
  };
}

let idCounter = 0;
export function newId(): string {
  idCounter = (idCounter + 1) % 1296;
  return (
    Date.now().toString(36) +
    idCounter.toString(36).padStart(2, "0") +
    Math.random().toString(36).slice(2, 8)
  );
}

// ---------- Loading ----------

/** Turns the stored JSON (or null on first run) into AppData, filling in defaults. */
export function parseData(json: string | null): AppData {
  if (json === null) return emptyData();
  const raw = JSON.parse(json) as Partial<AppData>;
  if (typeof raw.schemaVersion !== "number" || raw.schemaVersion > SCHEMA_VERSION) {
    throw new Error("Unsupported data format.");
  }
  if (!Array.isArray(raw.projects)) throw new Error("The data has no project list.");
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
  // Early builds stored the old default here although nobody could choose a shortcut yet.
  if (settings.shortcut === "Ctrl+Alt+Space") settings.shortcut = null;
  if (!["system", "light", "dark"].includes(settings.theme)) settings.theme = "system";
  return {
    schemaVersion: SCHEMA_VERSION,
    projects: raw.projects.map((p) => ({
      ...p,
      archived: !!p.archived,
      checkpoints: Array.isArray(p.checkpoints) ? p.checkpoints : [],
    })),
    // Format 1 had no big / rewardedOn: fill them in (the next save writes format 2).
    tasks: (Array.isArray(raw.tasks) ? raw.tasks : []).map((t) => ({
      ...t,
      big: t.big === true,
      rewardedOn: typeof t.rewardedOn === "string" ? t.rewardedOn : null,
    })),
    settings,
    celebratedOn: typeof raw.celebratedOn === "string" ? raw.celebratedOn : null,
    remindedOn: typeof raw.remindedOn === "string" ? raw.remindedOn : null,
    treats: (Array.isArray(raw.treats) ? raw.treats : [])
      .filter((t) => typeof t?.id === "string")
      .map((t) => ({ id: t.id, golden: t.golden === true })),
  };
}

// ---------- Projects ----------

export function findProject(data: AppData, id: string): Project | undefined {
  return data.projects.find((p) => p.id === id);
}

export function activeProjects(data: AppData): Project[] {
  return data.projects.filter((p) => !p.archived);
}

export function archivedProjects(data: AppData): Project[] {
  return data.projects.filter((p) => p.archived);
}

function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

export function createProject(data: AppData, name: string, now = Date.now()): Project {
  const clean = cleanName(name);
  if (!clean) throw new Error("A project needs a name.");
  const used = new Set(activeProjects(data).map((p) => p.color));
  const color =
    PROJECT_COLORS.find((c) => !used.has(c)) ??
    PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length];
  const project: Project = {
    id: newId(),
    name: clean,
    color,
    archived: false,
    createdAt: now,
    updatedAt: now,
    checkpoints: [],
  };
  data.projects.push(project);
  return project;
}

export function renameProject(data: AppData, id: string, name: string): void {
  const clean = cleanName(name);
  if (!clean) throw new Error("A project needs a name.");
  const p = findProject(data, id);
  if (p) p.name = clean;
}

export function setProjectColor(data: AppData, id: string, color: string): void {
  const p = findProject(data, id);
  if (p) p.color = color;
}

export function setArchived(data: AppData, id: string, archived: boolean): void {
  const p = findProject(data, id);
  if (p) p.archived = archived;
}

/** Deletes a project with its checkpoints and tasks. The UI confirms first. */
export function deleteProject(data: AppData, id: string): void {
  const p = findProject(data, id);
  if (!p) return;
  data.projects = data.projects.filter((x) => x.id !== id);
  data.tasks = data.tasks.filter((t) => t.projectId !== id);
  if (data.settings.lastProjectId === id) data.settings.lastProjectId = null;
  if (data.settings.shelfProjectId === id) data.settings.shelfProjectId = null;
}

/**
 * Moves an active project to `toIndex` among the active projects.
 * Archived projects keep their places in the underlying array.
 */
export function moveProject(data: AppData, id: string, toIndex: number): void {
  const active = activeProjects(data);
  const from = active.findIndex((p) => p.id === id);
  if (from < 0) return;
  const target = Math.max(0, Math.min(toIndex, active.length - 1));
  if (target === from) return;
  const [moved] = active.splice(from, 1);
  active.splice(target, 0, moved);
  // Write the new active order back into the active slots of the full list.
  let i = 0;
  data.projects = data.projects.map((p) => (p.archived ? p : active[i++]));
}

// ---------- Bookshelf ----------

/** FNV-1a: a small, stable string hash. */
function idHash(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** A book's size on the shelf, derived from the project ID so it never changes. */
export function bookSize(id: string): { width: number; height: number } {
  const hash = idHash(id);
  return { width: 58 + (hash % 15), height: 190 + ((hash >>> 8) % 41) };
}

/** Spine designs in the pixel art (src/fx/spine.ts). */
export const SPINE_STYLES = 4;

/** Which spine design a book wears, derived from the project ID like its size. */
export function spineStyle(id: string): number {
  return (idHash(id) >>> 16) % SPINE_STYLES;
}

/** The book to open: the last one selected if it is still on the shelf, else the most recently updated. */
export function shelfSelection(data: AppData): string | null {
  const active = activeProjects(data);
  const saved = data.settings.shelfProjectId;
  if (saved && active.some((p) => p.id === saved)) return saved;
  if (active.length === 0) return null;
  return active.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)).id;
}

/** Text colours for a spine. Keep in step with --spine-ink-dark / --spine-ink-light in styles.css. */
export const SPINE_INK = { dark: "#23191A", light: "#FFF8EF" } as const;

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio between two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Dark or light lettering, whichever reads better on the project colour. */
export function spineInk(color: string): "dark" | "light" {
  return contrastRatio(color, SPINE_INK.dark) >= contrastRatio(color, SPINE_INK.light) ? "dark" : "light";
}

// ---------- Checkpoints ----------

function cleanCheckpoint(whereIAm: string, nextStep: string) {
  const where = whereIAm.trim();
  const next = nextStep.replace(/[\r\n]+/g, " ").trim();
  if (!where && !next) throw new Error("Write where you are or a next step.");
  return { where, next };
}

export function addCheckpoint(
  data: AppData,
  projectId: string,
  whereIAm: string,
  nextStep: string,
  now = Date.now(),
): Checkpoint {
  const p = findProject(data, projectId);
  if (!p) throw new Error("Unknown project.");
  const { where, next } = cleanCheckpoint(whereIAm, nextStep);
  const cp: Checkpoint = { id: newId(), at: now, whereIAm: where, nextStep: next };
  p.checkpoints.push(cp);
  p.updatedAt = now;
  return cp;
}

/** Fixes the latest checkpoint. Earlier ones cannot be changed. */
export function editLatestCheckpoint(
  data: AppData,
  projectId: string,
  whereIAm: string,
  nextStep: string,
  now = Date.now(),
): void {
  const p = findProject(data, projectId);
  const latest = p?.checkpoints.at(-1);
  if (!p || !latest) throw new Error("There is no checkpoint to edit.");
  const { where, next } = cleanCheckpoint(whereIAm, nextStep);
  latest.whereIAm = where;
  latest.nextStep = next;
  latest.editedAt = now;
}

/** Latest non-empty "where I am", so a next-step-only checkpoint doesn't blank the card. */
export function latestWhere(p: Project): Checkpoint | undefined {
  return p.checkpoints.findLast((c) => c.whereIAm !== "");
}

/** Latest non-empty next step. */
export function latestNextStep(p: Project): string {
  return p.checkpoints.findLast((c) => c.nextStep !== "")?.nextStep ?? "";
}

// ---------- Tasks ----------

export function findTask(data: AppData, id: string): Task | undefined {
  return data.tasks.find((t) => t.id === id);
}

export function openTaskCount(data: AppData, projectId: string): number {
  return data.tasks.filter((t) => t.projectId === projectId && !t.done).length;
}

/** Open tasks of a project, in the user's order. */
export function openTasks(data: AppData, projectId: string): Task[] {
  return data.tasks.filter((t) => t.projectId === projectId && !t.done);
}

/** Completed tasks of a project, most recently completed first. */
export function doneTasks(data: AppData, projectId: string): Task[] {
  return data.tasks
    .filter((t) => t.projectId === projectId && t.done)
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
}

function cleanTaskText(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new Error("A task needs some text.");
  return clean;
}

function touchProject(data: AppData, projectId: string | null, now: number) {
  if (projectId === null) return;
  const p = findProject(data, projectId);
  if (p) p.updatedAt = now;
}

/** "!big Write the report" → a big task "Write the report". Any case; the prefix needs a space after it. */
export function parseBigPrefix(text: string): { text: string; big: boolean } {
  const m = /^\s*!big(?:\s+|$)/i.exec(text);
  return m ? { text: text.slice(m[0].length), big: true } : { text, big: false };
}

/** Adds a task to a project, or a loose task straight into Today when projectId is null. A leading "!big" makes it big. */
export function addTask(data: AppData, projectId: string | null, text: string, now = Date.now(), today = false): Task {
  if (projectId !== null && !findProject(data, projectId)) throw new Error("Unknown project.");
  const parsed = parseBigPrefix(text);
  const task: Task = {
    id: newId(),
    projectId,
    text: cleanTaskText(parsed.text),
    done: false,
    doneAt: null,
    today: today || projectId === null,
    createdAt: now,
    big: parsed.big,
    rewardedOn: null,
  };
  data.tasks.push(task);
  touchProject(data, projectId, now);
  return task;
}

export function editTask(data: AppData, id: string, text: string, now = Date.now()): void {
  const t = findTask(data, id);
  if (!t) return;
  t.text = cleanTaskText(text);
  touchProject(data, t.projectId, now);
}

/**
 * Completes a task. 	odayCleared is true when this finished the last open task in Today,
 * the first time that happens on this day (so the big celebration plays at most once a day).
 */
/**
 * Completes a task. `rewarded` is true the first time the task is completed on a given day:
 * only then does it earn its sound and surprise roll (re-ticking earns nothing new).
 */
export function completeTask(
  data: AppData,
  id: string,
  now = Date.now(),
): { todayCleared: boolean; rewarded: boolean } {
  const t = findTask(data, id);
  if (!t || t.done) return { todayCleared: false, rewarded: false };
  const wasInToday = todayTasks(data, now).includes(t);
  t.done = true;
  t.doneAt = now;
  touchProject(data, t.projectId, now);
  const today = localDate(now);
  const rewarded = t.rewardedOn !== today;
  // Celebrate every time Today empties, but not for an untick + re-tick (re-ticks earn nothing).
  const todayCleared = wasInToday && rewarded && todayOpenCount(data, now) === 0;
  if (todayCleared) data.celebratedOn = today;
  t.rewardedOn = today;
  if (t.fedOn !== today && !data.treats.some((x) => x.id === id)) data.treats.push({ id, golden: t.big });
  return { todayCleared, rewarded };
}

/** Undoes a completion and takes back its treat if the dog hasn't eaten it. A task finished on an earlier day does not jump back into Today. */
export function reopenTask(data: AppData, id: string, now = Date.now()): void {
  const t = findTask(data, id);
  if (!t || !t.done) return;
  if (t.projectId !== null && t.doneAt !== null && t.doneAt < startOfDay(now)) t.today = false;
  t.done = false;
  t.doneAt = null;
  data.treats = data.treats.filter((x) => x.id !== id);
  touchProject(data, t.projectId, now);
}

export function deleteTask(data: AppData, id: string, now = Date.now()): void {
  const t = findTask(data, id);
  if (!t) return;
  data.tasks = data.tasks.filter((x) => x.id !== id);
  touchProject(data, t.projectId, now);
}

/** Loose tasks always stay in Today: they can only be deleted. */
export function setToday(data: AppData, id: string, today: boolean): void {
  const t = findTask(data, id);
  if (t && t.projectId !== null) t.today = today;
}

/** Moves an open task to `toIndex` among its project's open tasks. */
export function moveTask(data: AppData, id: string, toIndex: number): void {
  const t = findTask(data, id);
  if (!t || t.done) return;
  const inSlot = (x: Task) => x.projectId === t.projectId && !x.done;
  const open = data.tasks.filter(inSlot);
  const from = open.indexOf(t);
  const target = Math.max(0, Math.min(toIndex, open.length - 1));
  if (target === from) return;
  open.splice(from, 1);
  open.splice(target, 0, t);
  let i = 0;
  data.tasks = data.tasks.map((x) => (inSlot(x) ? open[i++] : x));
}

/**
 * The Today list: tasks marked for today that are unfinished, or were finished today.
 * Unfinished first, then finished; loose tasks first, then grouped by project order;
 * archived projects left out.
 */
export function todayTasks(data: AppData, now = Date.now()): Task[] {
  const dayStart = startOfDay(now);
  const order = new Map<string | null, number>(activeProjects(data).map((p, i) => [p.id, i]));
  order.set(null, -1);
  const list = data.tasks.filter(
    (t) => t.today && order.has(t.projectId) && (!t.done || (t.doneAt ?? 0) >= dayStart),
  );
  const rank = (t: Task) => (t.done ? 1 : 0);
  // Array.prototype.sort is stable, so the user's task order is kept within each group.
  return list.sort((a, b) => rank(a) - rank(b) || order.get(a.projectId)! - order.get(b.projectId)!);
}

/** Drops loose tasks finished before today: nothing shows them any more. Returns true if any were dropped. */
export function pruneLooseDone(data: AppData, now = Date.now()): boolean {
  const dayStart = startOfDay(now);
  const before = data.tasks.length;
  data.tasks = data.tasks.filter((t) => !(t.projectId === null && t.done && (t.doneAt ?? 0) < dayStart));
  return data.tasks.length !== before;
}

export function setBig(data: AppData, id: string, big: boolean): void {
  const t = findTask(data, id);
  if (t) t.big = big;
}

/** The dog eats a treat: it leaves the basket for good. Returns it, or null if it wasn't there. */
export function feedTreat(data: AppData, id: string, now = Date.now()): Treat | null {
  const treat = data.treats.find((x) => x.id === id);
  if (!treat) return null;
  data.treats = data.treats.filter((x) => x !== treat);
  const t = findTask(data, id);
  if (t) t.fedOn = localDate(now);
  return treat;
}

/**
 * The treats the basket draws, from the bottom of the pile up: at most `room`. Golden ones lie on
 * top, so they are never buried, and in a full basket biscuits are the ones left out.
 */
export function treatPile(treats: Treat[], room: number): Treat[] {
  const golden = treats.filter((t) => t.golden).slice(0, room);
  return [...treats.filter((t) => !t.golden).slice(0, room - golden.length), ...golden];
}

/** Tasks in Today's Completed section. */
export function todayDoneTasks(data: AppData, now = Date.now()): Task[] {
  return todayTasks(data, now).filter((t) => t.done);
}

/** "Clear completed": deletes Today's finished tasks; their treats stay in the basket. */
export function clearCompletedToday(data: AppData, now = Date.now()): number {
  const done = todayDoneTasks(data, now);
  if (!done.length) return 0;
  const gone = new Set(done.map((t) => t.id));
  data.tasks = data.tasks.filter((t) => !gone.has(t.id));
  return done.length;
}

/** Open tasks shown in the quick note window: a project's, or the loose ones when projectId is null. */
export function openTasksFor(data: AppData, projectId: string | null): Task[] {
  return data.tasks.filter((t) => t.projectId === projectId && !t.done);
}

/** Quick note select value for "No project · Today" (a loose task). */
export const CAPTURE_LOOSE = "";

/**
 * Which entry the quick note window selects: the one asked for if it is offered, else the last
 * used project, else the first entry. Opening the window and switching to Task mode ask for
 * CAPTURE_LOOSE; it is only offered in Task mode. Null when nothing is offered.
 */
export function captureSelection(offered: string[], wanted: string | null, last: string | null): string | null {
  if (wanted !== null && offered.includes(wanted)) return wanted;
  if (last && offered.includes(last)) return last;
  return offered[0] ?? null;
}

export function todayOpenCount(data: AppData, now = Date.now()): number {
  return todayTasks(data, now).filter((t) => !t.done).length;
}

/** Milliseconds until the next local midnight. */
export function msUntilMidnight(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  return d.getTime() - now;
}

// ---------- Time ----------

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", "3 weeks ago", or a date. */
export function timeAgo(then: number, now = Date.now()): string {
  const min = Math.floor((now - then) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hours = Math.floor(min / 60);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  if (then >= startOfToday.getTime()) return `${hours} h ago`;
  const days = Math.round((startOfToday.getTime() - startOfDay(then)) / 86400000);
  if (days <= 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return new Date(then).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Local date as YYYY-MM-DD. */
export function localDate(t = Date.now()): string {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- Daily reminder ----------

/** If the reminder fires later than this after its time (sleep, busy machine), it is skipped. */
export const REMINDER_GRACE_MS = 20 * 60_000;

/** The next moment matching `time` ("HH:MM", local) that is after `now`. */
export function nextReminderAt(time: string, now = Date.now()): number {
  const [hh, mm] = time.split(":").map(Number);
  const d = new Date(now);
  d.setHours(hh || 0, mm || 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * Should a reminder due at `dueAt` be shown at `now`? Only if it's on, not too late
 * (a missed time is skipped), and none was shown today yet.
 */
export function shouldRemind(data: AppData, dueAt: number, now = Date.now()): boolean {
  const late = now - dueAt;
  return (
    data.settings.reminderOn &&
    late >= 0 &&
    late <= REMINDER_GRACE_MS &&
    data.remindedOn !== localDate(dueAt)
  );
}

// ---------- Shortcut recording ----------

export interface KeyInfo {
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  /**
   * Layout-aware key code (KeyboardEvent.keyCode): on AZERTY the key labelled A gives 65 ("A").
   * System shortcuts are registered by this letter, not by physical position (`code`).
   */
  keyCode: number;
}

function keyName(e: KeyInfo): string | null {
  const k = e.keyCode;
  if (k >= 65 && k <= 90) return String.fromCharCode(k);
  if (k >= 48 && k <= 57) return String.fromCharCode(k);
  if (k >= 112 && k <= 135) return `F${k - 111}`;
  if (k === 32) return "Space";
  // Fallback: physical position (e.g. if keyCode is unavailable).
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.code)) return e.code;
  if (e.code === "Space") return "Space";
  return null;
}

/**
 * Turns a key press into a shortcut such as "Ctrl+Alt+N".
 * Returns null while only modifiers are held, or "needs-modifier" for a bare key.
 */
export function shortcutFromKey(e: KeyInfo): string | null | "needs-modifier" {
  const key = keyName(e);
  if (!key) return null;
  if (!e.ctrlKey && !e.altKey && !e.metaKey) return "needs-modifier";
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Super");
  parts.push(key);
  return parts.join("+");
}
