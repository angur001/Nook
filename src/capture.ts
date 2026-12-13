// Quick capture window. It never writes the data file itself: it sends the entry to the
// main window and clears its draft only once the main window confirms.
import "./styles.css";
import "./capture.css";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { EV, type CaptureAdd, type CaptureComplete, type CaptureResult, type ProjectsPayload } from "./bridge.ts";
import { createCheck } from "./fx/check.ts";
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
  h(
    "footer",
    { class: "row-end" },
    h("span", { class: "hint" }, "Ctrl+Enter save · Ctrl+1/2 type · Ctrl+P project · ↓ tasks"),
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

/** Lists the open tasks of the selected project; keeps keyboard focus on the same row position. */
function renderTasks() {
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

/** Base window height (as in tauri.conf.json) plus room for the task list. */
const BASE_HEIGHT = 340;
let height = BASE_HEIGHT;
function fitWindow() {
  const want = BASE_HEIGHT + (tasksBlock.hidden ? 0 : Math.ceil(tasksBlock.getBoundingClientRect().height) + 10);
  if (want === height) return;
  height = want;
  void getCurrentWindow().setSize(new LogicalSize(520, want));
}

async function tick(taskId: string, big: boolean, li: HTMLElement) {
  li.classList.add("done");
  const result = await send(EV.captureComplete, { requestId: `${Date.now()}-${Math.random()}`, taskId });
  if (!result.ok) {
    li.classList.remove("done");
    status.textContent = result.error ?? "Could not complete the task.";
    return;
  }
  if (result.rewarded) (big ? sounds.thud : sounds.pop)(result.step ?? 0);
  // The main window sends the new list right after; drop the row now so it feels instant.
  projects.tasks = projects.tasks.filter((t) => t.id !== taskId);
  renderTasks();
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

async function submit() {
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
  populate();
  close();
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
    status.textContent = "";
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
    // Enter in a one-line field saves too.
    e.preventDefault();
    void submit();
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
