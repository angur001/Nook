// Quick capture window. It never writes the data file itself: it sends the entry to the
// main window and clears its draft only once the main window confirms.
import "./styles.css";
import "./capture.css";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { EV, type CaptureAdd, type CaptureComplete, type CaptureResult, type ProjectsPayload } from "./bridge.ts";
import { createCheck } from "./fx/check.ts";
import * as fx from "./fx/effects.ts";
import { autoGrow, h } from "./dom.ts";
import { icon } from "./icons.ts";
import { configureFx, sounds } from "./fx/sounds.ts";
import { applyTheme } from "./theme.ts";

type Mode = "checkpoint" | "task";
/** Select value for "No project · Today" (a loose task). Only offered in task mode. */
const LOOSE = "";

interface Draft {
  /** A project id, LOOSE, or null when nothing was picked yet. */
  projectId: string | null;
  mode: Mode;
  where: string;
  next: string;
  task: string;
}

const DRAFT_KEY = "nook.quickDraft";

function readDraft(): Draft {
  const empty: Draft = { projectId: null, mode: "checkpoint", where: "", next: "", task: "" };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") };
  } catch {
    return empty;
  }
}

let projects: ProjectsPayload = {
  available: true,
  fx: { animations: true, sound: true, volume: 0.6 },
  theme: "system",
  projects: [],
  lastProjectId: null,
  tasks: [],
};
/** False until the main window has sent the real project list. */
let received = false;
configureFx(() => projects.fx);
let draft = readDraft();
let busy = false;

// ---------- Elements ----------

const select = h("select", { class: "input select", "aria-label": "Project", title: "Project (Ctrl+P)", "aria-keyshortcuts": "Control+P" });
const modeRadio = (mode: Mode, label: string, keys: string) => {
  const input = h("input", { type: "radio", name: "mode", value: mode, "aria-keyshortcuts": keys });
  input.dataset.mode = mode;
  input.addEventListener("change", () => {
    draft.mode = mode;
    storeDraft();
    applyMode();
    focusField();
  });
  return h("label", { class: "seg", title: keys }, input, h("span", {}, label));
};
const modes = h(
  "div",
  { class: "segmented", role: "radiogroup", "aria-label": "Type" },
  modeRadio("checkpoint", "Checkpoint", "Ctrl+1"),
  modeRadio("task", "Task", "Ctrl+2"),
);

const whereEl = h("textarea", { class: "input textarea", rows: 3, placeholder: "Where I am", "aria-label": "Where I am" });
autoGrow(whereEl);
const nextEl = h("input", { class: "input", placeholder: "Next step", "aria-label": "Next step", maxlength: 300 });
const taskEl = h("input", { class: "input", placeholder: "New task (start with !big for a big one)", "aria-label": "Task", maxlength: 300 });
const checkpointFields = h("div", { class: "capture-fields" }, whereEl, nextEl);
const taskFields = h("div", { class: "capture-fields" }, taskEl);
const status = h("p", { class: "form-error", role: "alert" });
/** Brief "saved" note after Enter saves and the window stays open. */
const savedNote = h("p", { class: "hint capture-saved", role: "status" });
let savedTimer = 0;
/** The selected project's open tasks (or the loose ones), tickable. */
const MAX_TASKS = 5;
const taskList = h("ul", { class: "capture-task-list", "aria-label": "Open tasks" });
const moreEl = h("p", { class: "muted small" });
const tasksBlock = h("section", { class: "capture-tasks" }, h("h2", { class: "capture-tasks-title" }, "Open tasks"), taskList, moreEl);
const saveBtn = h("button", { type: "submit", class: "btn btn-primary" }, "Save");

const form = h(
  "form",
  { class: "capture" },
  h(
    "header",
    { class: "capture-head", "data-tauri-drag-region": true },
    h("span", { class: "capture-title", "data-tauri-drag-region": true }, "Quick note"),
    h("button", { type: "button", class: "icon-btn", "aria-label": "Close (Esc)", title: "Close (Esc)", onclick: () => close() }, icon("close")),
  ),
  h("div", { class: "capture-row" }, select, modes),
  checkpointFields,
  taskFields,
  tasksBlock,
  status,
  savedNote,
  h(
    "footer",
    { class: "row-end capture-footer" },
    h("span", { class: "hint" }, "Enter save · Ctrl+Enter save and close · Ctrl+1/2 · Ctrl+P · ↓ tasks"),
    saveBtn,
  ),
);


const root = document.getElementById("capture")!;

// ---------- Behaviour ----------

function storeDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

/**
 * Rebuilds the project list for the current mode and selects `wanted` if it is offered,
 * else the last used project, else the first entry.
 */
function fillSelect(wanted: string | null) {
  const options = projects.projects.map((p) => h("option", { value: p.id }, p.name));
  if (draft.mode === "task") options.unshift(h("option", { value: LOOSE }, "No project · Today"));
  select.replaceChildren(...options);
  const offered = [...select.options].map((o) => o.value);
  const last = projects.lastProjectId;
  select.value =
    wanted !== null && offered.includes(wanted) ? wanted : last && offered.includes(last) ? last : (offered[0] ?? "");
  draft.projectId = offered.length ? select.value : null;
}

function applyMode() {
  // Checkpoints need a project; with none yet, only loose tasks can be captured.
  const noProjects = received && projects.projects.length === 0;
  if (noProjects) draft.mode = "task";
  const cp = modes.querySelector<HTMLInputElement>("input[data-mode=checkpoint]")!;
  cp.disabled = noProjects;
  cp.parentElement!.title = noProjects ? "Create a project in Nook to add checkpoints" : "";
  fillSelect(select.value === "" && draft.mode === "task" ? LOOSE : select.value || draft.projectId);
  checkpointFields.hidden = draft.mode !== "checkpoint";
  taskFields.hidden = draft.mode !== "task";
  for (const r of modes.querySelectorAll<HTMLInputElement>("input")) r.checked = r.value === draft.mode;
  renderTasks();
}

const checks = () => [...taskList.querySelectorAll<HTMLButtonElement>(".check")];

/** Rows still sliding out after a tick: a new list waits for them, so nothing vanishes mid-animation. */
let leaving = 0;
let renderLater = false;

/** Lists the open tasks of the selected project; keeps keyboard focus on the same row position. */
function renderTasks() {
  if (leaving) {
    renderLater = true;
    return;
  }
  renderLater = false;
  const focused = checks().indexOf(document.activeElement as HTMLButtonElement);
  const wanted = select.value === LOOSE ? null : select.value;
  const all = select.options.length ? projects.tasks.filter((t) => t.projectId === wanted) : [];
  taskList.replaceChildren(
    ...all.slice(0, MAX_TASKS).map((t) => {
      const li = h("li", { class: "capture-task" });
      const check = createCheck({ label: t.text, big: t.big, checked: false, onToggle: () => void tick(t.id, t.big, li) });
      li.append(check, h("span", { class: "capture-task-text" }, t.text));
      return li;
    }),
  );
  moreEl.textContent = all.length > MAX_TASKS ? `+${all.length - MAX_TASKS} more` : "";
  moreEl.hidden = all.length <= MAX_TASKS;
  tasksBlock.hidden = all.length === 0;
  if (focused >= 0) (checks()[Math.min(focused, checks().length - 1)] ?? fieldFor(draft.mode)).focus();
  fitWindow();
}

/** The window's smallest height (as in tauri.conf.json); it grows to fit the fields and the task list. */
const BASE_HEIGHT = 340;
function fitWindow() {
  if (root.firstChild !== form) return;
  // Content ends at the lowest visible block (hidden ones measure 0); then a gap, the footer and
  // the frame's bottom padding.
  const footer = form.querySelector<HTMLElement>(".capture-footer")!;
  const bottom = Math.max(...[checkpointFields, taskFields, tasksBlock, status, savedNote].map((el) => el.getBoundingClientRect().bottom));
  const need = Math.ceil(bottom + 10 + footer.offsetHeight + 15);
  const want = Math.max(BASE_HEIGHT, need);
  // Compare with the real window, not a remembered value: a reload or hide/show must still fit.
  if (Math.abs(want - window.innerHeight) < 2) return;
  void getCurrentWindow().setSize(new LogicalSize(520, want));
}

async function tick(taskId: string, big: boolean, li: HTMLElement) {
  const check = li.querySelector<HTMLElement>(".check")!;
  li.classList.add("done");
  check.setAttribute("aria-checked", "true");
  leaving++;
  const result = await send(EV.captureComplete, { requestId: `${Date.now()}-${Math.random()}`, taskId });
  if (!result.ok) {
    leaving--;
    li.classList.remove("done");
    check.setAttribute("aria-checked", "false");
    status.textContent = result.error ?? "Could not complete the task.";
    if (renderLater) renderTasks();
    return;
  }
  // Same reward as in the app (pop, bounce, confetti), then the row slides out.
  fx.taskCompleted(check, { big, step: result.step ?? 0, rewarded: !!result.rewarded });
  // Keyboard focus moves to the next task (or back to the field) once the row has gone.
  const wasFocused = document.activeElement === check;
  const at = checks().indexOf(check as HTMLButtonElement);
  fx.leaveRow(li, () => {
    leaving--;
    projects.tasks = projects.tasks.filter((t) => t.id !== taskId);
    li.remove();
    renderTasks();
    if (wasFocused) (checks()[Math.min(at, checks().length - 1)] ?? fieldFor(draft.mode)).focus();
  });
}

const fieldFor = (mode: Mode) => (mode === "checkpoint" ? nextEl : taskEl);

function hasText() {
  return !!(draft.where.trim() || draft.next.trim() || draft.task.trim());
}

/** Fills the form from the draft and the latest project list. */
function populate() {
  root.replaceChildren(form);
  // Last used project, unless an unsaved draft belongs to another project.
  // A "No project · Today" choice sticks in task mode: it is a deliberate pick.
  const keep = (draft.mode === "task" && draft.projectId === LOOSE) || hasText();
  select.replaceChildren();
  fillSelect(keep ? draft.projectId : null);
  whereEl.value = draft.where;
  nextEl.value = draft.next;
  taskEl.value = draft.task;
  whereEl.dispatchEvent(new Event("input"));
  status.textContent = projects.available ? "" : "Nook couldn't read its data file. Open Nook to fix it first.";
  applyMode();
  if (received) storeDraft();
}

function focusField() {
  const el = draft.mode === "checkpoint" ? whereEl : taskEl;
  el.focus();
  const end = el.value.length;
  el.setSelectionRange(end, end);
}

function close() {
  void invoke("hide_capture");
}

// Results from the main window, matched by request id.
const waiting = new Map<string, (r: CaptureResult) => void>();

function send(event: string, req: CaptureAdd | CaptureComplete): Promise<CaptureResult> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(req.requestId);
      resolve({ requestId: req.requestId, ok: false, error: "Nook didn't answer. Your text is kept; try again." });
    }, 3000);
    waiting.set(req.requestId, (r) => {
      clearTimeout(timer);
      waiting.delete(req.requestId);
      resolve(r);
    });
    void emit(event, req);
  });
}

/** Sends the entry to the main window. Enter keeps the window open for the next one; Ctrl+Enter and Save close it. */
async function submit(closeAfter = true) {
  if (busy) return;
  const projectId = select.value;
  if (draft.mode === "checkpoint" && !projectId) return;
  const requestId = `${Date.now()}-${Math.random()}`;
  let req: CaptureAdd;
  if (draft.mode === "checkpoint") {
    if (!whereEl.value.trim() && !nextEl.value.trim()) {
      status.textContent = "Write where you are, a next step, or both.";
      return whereEl.focus();
    }
    req = { requestId, projectId, kind: "checkpoint", whereIAm: whereEl.value, nextStep: nextEl.value };
  } else {
    if (!taskEl.value.trim()) {
      status.textContent = "Write the task first.";
      return taskEl.focus();
    }
    req = { requestId, projectId: projectId === LOOSE ? null : projectId, kind: "task", text: taskEl.value };
  }

  busy = true;
  saveBtn.disabled = true;
  const result = await send(EV.captureAdd, req);
  busy = false;
  saveBtn.disabled = false;
  if (!result.ok) {
    status.textContent = result.error ?? "Could not save.";
    return;
  }
  // Saved: clear only the fields that were sent.
  if (req.kind === "checkpoint") {
    draft.where = draft.next = "";
    sounds.checkpoint(); // Keeps playing after the window hides.
  } else draft.task = "";
  storeDraft();
  if (closeAfter) {
    populate();
    close();
    return;
  }
  // Stay open: empty the sent fields and carry on typing. The task list refreshes when the main
  // window publishes the new data.
  if (req.kind === "checkpoint") {
    whereEl.value = nextEl.value = "";
    whereEl.style.height = "";
  } else taskEl.value = "";
  savedNote.textContent = req.kind === "checkpoint" ? "Checkpoint saved" : "Task added";
  clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => (savedNote.textContent = ""), 2000);
  focusField();
  requestAnimationFrame(fitWindow);
}

// ---------- Events ----------

select.addEventListener("change", () => {
  draft.projectId = select.value;
  storeDraft();
  renderTasks();
});
for (const [el, key] of [
  [whereEl, "where"],
  [nextEl, "next"],
  [taskEl, "task"],
] as const) {
  el.addEventListener("input", () => {
    draft[key] = el.value;
    if (el === whereEl) requestAnimationFrame(fitWindow); // the textarea grows as you type
    status.textContent = "";
    savedNote.textContent = "";
    storeDraft();
  });
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  void submit();
});

document.addEventListener("keydown", (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  const list = checks();
  const at = list.indexOf(e.target as HTMLButtonElement);
  if (ctrl && (e.key === "1" || e.key === "2")) {
    e.preventDefault();
    const radio = modes.querySelector<HTMLInputElement>(`input[data-mode=${e.key === "1" ? "checkpoint" : "task"}]`)!;
    if (!radio.disabled && !radio.checked) radio.click();
    else focusField();
  } else if (ctrl && e.key.toLowerCase() === "p") {
    e.preventDefault();
    select.focus();
  } else if (e.key === "ArrowDown" && !e.altKey && e.target === whereEl && whereEl.selectionStart === whereEl.value.length) {
    // From the end of "Where I am", down goes on to "Next step".
    e.preventDefault();
    nextEl.focus();
  } else if (e.key === "ArrowDown" && !e.altKey && e.target === fieldFor(draft.mode) && list.length) {
    e.preventDefault();
    list[0].focus();
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && at >= 0) {
    e.preventDefault();
    const next = at + (e.key === "ArrowDown" ? 1 : -1);
    if (next < 0) fieldFor(draft.mode).focus();
    else list[Math.min(next, list.length - 1)].focus();
  } else if (e.key === "Escape") {
    e.preventDefault();
    close();
  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    void submit();
  } else if (e.key === "Enter" && (e.target === nextEl || e.target === taskEl)) {
    // Enter in a one-line field saves and keeps the window open for the next entry.
    e.preventDefault();
    void submit(false);
  }
});

async function init() {
  await applyTheme(projects.theme);
  await listen<ProjectsPayload>(EV.projects, (e) => {
    if (e.payload.theme !== projects.theme) void applyTheme(e.payload.theme);
    projects = e.payload;
    received = true;
    // Don't disturb the form while it's in use; refresh the list only.
    if (document.hasFocus() && root.firstChild === form) {
      applyMode();
    } else populate();
  });
  await listen<CaptureResult>(EV.captureResult, (e) => waiting.get(e.payload.requestId)?.(e.payload));
  await listen(EV.captureShown, () => {
    draft = readDraft();
    populate();
    focusField();
  });
  populate();
  await emit(EV.captureReady);
  await invoke("window_ready", { label: "capture" });
}

void init();
