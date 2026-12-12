// Quick capture window. It never writes the data file itself: it sends the entry to the
// main window and clears its draft only once the main window confirms.
import "./styles.css";
import "./capture.css";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { EV, type CaptureAdd, type CaptureResult, type ProjectsPayload } from "./bridge.ts";
import { autoGrow, h } from "./dom.ts";
import { icon } from "./icons.ts";
import { configureFx, playChime } from "./sound.ts";

type Mode = "checkpoint" | "task";
interface Draft {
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
  projects: [],
  lastProjectId: null,
};
configureFx(() => projects.fx);
let draft = readDraft();
let busy = false;

// ---------- Elements ----------

const select = h("select", { class: "input select", "aria-label": "Project" });
const modeRadio = (mode: Mode, label: string) => {
  const input = h("input", { type: "radio", name: "mode", value: mode });
  input.addEventListener("change", () => {
    draft.mode = mode;
    storeDraft();
    applyMode();
    focusField();
  });
  return h("label", { class: "seg" }, input, h("span", {}, label));
};
const modes = h(
  "div",
  { class: "segmented", role: "radiogroup", "aria-label": "Type" },
  modeRadio("checkpoint", "Checkpoint"),
  modeRadio("task", "Task"),
);

const whereEl = h("textarea", { class: "input textarea", rows: 3, placeholder: "Where I am", "aria-label": "Where I am" });
autoGrow(whereEl);
const nextEl = h("input", { class: "input", placeholder: "Next step", "aria-label": "Next step", maxlength: 300 });
const taskEl = h("input", { class: "input", placeholder: "New task", "aria-label": "Task", maxlength: 300 });
const checkpointFields = h("div", { class: "capture-fields" }, whereEl, nextEl);
const taskFields = h("div", { class: "capture-fields" }, taskEl);
const status = h("p", { class: "form-error", role: "alert" });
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
  status,
  h(
    "footer",
    { class: "row-end" },
    h("span", { class: "hint" }, "Ctrl+Enter save · Esc close"),
    saveBtn,
  ),
);

const noProjects = h(
  "div",
  { class: "capture capture-empty" },
  h("p", {}, "Create a project in Nook first."),
  h("div", { class: "row-end" },
    h("button", { class: "btn", onclick: () => close() }, "Close"),
    h("button", { class: "btn btn-primary", onclick: () => { void invoke("open_main"); close(); } }, "Open Nook"),
  ),
);

const root = document.getElementById("capture")!;

// ---------- Behaviour ----------

function storeDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

function applyMode() {
  checkpointFields.hidden = draft.mode !== "checkpoint";
  taskFields.hidden = draft.mode !== "task";
  for (const r of modes.querySelectorAll<HTMLInputElement>("input")) r.checked = r.value === draft.mode;
}

function hasText() {
  return !!(draft.where.trim() || draft.next.trim() || draft.task.trim());
}

/** Fills the form from the draft and the latest project list. */
function populate() {
  if (projects.available && projects.projects.length === 0) {
    root.replaceChildren(noProjects);
    return;
  }
  root.replaceChildren(form);
  const ids = projects.projects.map((p) => p.id);
  // Last used project, unless an unsaved draft belongs to another project.
  const preferred =
    hasText() && draft.projectId && ids.includes(draft.projectId)
      ? draft.projectId
      : projects.lastProjectId && ids.includes(projects.lastProjectId)
        ? projects.lastProjectId
        : ids[0];
  select.replaceChildren(...projects.projects.map((p) => h("option", { value: p.id }, p.name)));
  if (preferred) select.value = preferred;
  draft.projectId = select.value || null;
  whereEl.value = draft.where;
  nextEl.value = draft.next;
  taskEl.value = draft.task;
  whereEl.dispatchEvent(new Event("input"));
  status.textContent = projects.available ? "" : "Nook couldn't read its data file. Open Nook to fix it first.";
  applyMode();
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

function send(req: CaptureAdd): Promise<CaptureResult> {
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
    void emit(EV.captureAdd, req);
  });
}

async function submit() {
  if (busy) return;
  const projectId = select.value;
  if (!projectId) return;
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
    req = { requestId, projectId, kind: "task", text: taskEl.value };
  }

  busy = true;
  saveBtn.disabled = true;
  const result = await send(req);
  busy = false;
  saveBtn.disabled = false;
  if (!result.ok) {
    status.textContent = result.error ?? "Could not save.";
    return;
  }
  // Saved: clear only the fields that were sent.
  if (req.kind === "checkpoint") {
    draft.where = draft.next = "";
    playChime(); // Keeps playing after the window hides.
  } else draft.task = "";
  storeDraft();
  populate();
  close();
}

// ---------- Events ----------

select.addEventListener("change", () => {
  draft.projectId = select.value;
  storeDraft();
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
  if (e.key === "Escape") {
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
  await listen<ProjectsPayload>(EV.projects, (e) => {
    projects = e.payload;
    // Don't disturb the form while it's in use; refresh the list only.
    if (document.hasFocus() && root.firstChild === form) {
      const current = select.value;
      select.replaceChildren(...projects.projects.map((p) => h("option", { value: p.id }, p.name)));
      if (projects.projects.some((p) => p.id === current)) select.value = current;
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
