import { autoGrow, confirmDialog, h } from "../dom.ts";
import {
  addCheckpoint,
  deleteProject,
  editLatestCheckpoint,
  findProject,
  PROJECT_COLORS,
  renameProject,
  setArchived,
  setProjectColor,
  timeAgo,
  type Checkpoint,
  type Project,
} from "../model.ts";
import { go, LEAVE_EVENT, refresh } from "../router.ts";
import { data, save } from "../store.ts";
import { projectTasksSection } from "./tasks.ts";
import { topNav } from "./nav.ts";
import * as fx from "../fx/effects.ts";

/** History is folded each time a project page opens; a redraw on the same page keeps it as the user left it. */
let historyOpen = false;
window.addEventListener(LEAVE_EVENT, () => (historyOpen = false));

export function projectView(id: string): HTMLElement {
  const p = findProject(data, id);
  if (!p || p.archived) {
    queueMicrotask(() => go({ name: "home" }));
    return h("main", { class: "page" });
  }

  return h(
    "main",
    { class: "page", style: `--project-color: ${p.color}` },
    topNav("projects"),
    h(
      "div",
      { class: "tab-head project-head" },
      ...titleBlock(p),
      h(
        "div",
        { class: "row-end project-actions" },
        h(
          "button",
          {
            class: "btn btn-ghost",
            onclick: async () => {
              if (await confirmDialog(`Archive "${p.name}"? You can restore it from the archive.`, "Archive")) {
                setArchived(data, p.id, true);
                save();
                go({ name: "home" });
              }
            },
          },
          "Archive",
        ),
        h(
          "button",
          {
            class: "btn btn-danger-ghost",
            onclick: async () => {
              const ok = await confirmDialog(
                `Delete "${p.name}" for good? Its checkpoints and tasks will be gone. This cannot be undone. (Archive keeps it out of the way instead.)`,
                "Delete",
                true,
              );
              if (ok) {
                deleteProject(data, p.id);
                save();
                go({ name: "home" });
              }
            },
          },
          "Delete…",
        ),
      ),
    ),
    h("div", { class: "project-body" }, checkpointButton(p), projectTasksSection(p), history(p)),
  );
}

/** The project name (click, Enter or F2 to rename) and its colour dots, for the title row. */
function titleBlock(p: Project): HTMLElement[] {
  const title = h("h1", { class: "project-title", title: "Click to rename", tabindex: 0 }, p.name);
  const startRename = () => {
    const input = h("input", { class: "input input-title", value: p.name, maxlength: 80, "aria-label": "Project name" });
    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      if (commit && input.value.trim() && input.value.trim() !== p.name) {
        renameProject(data, p.id, input.value);
        save();
      }
      refresh();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    title.replaceWith(input);
    input.focus();
    input.select();
  };
  title.addEventListener("click", startRename);
  title.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "F2") startRename();
  });

  const swatches = h(
    "div",
    { class: "swatches", role: "radiogroup", "aria-label": "Project colour" },
    PROJECT_COLORS.map((c) =>
      h("button", {
        class: "swatch",
        role: "radio",
        "aria-checked": String(c === p.color),
        "aria-label": `Colour ${c}`,
        style: `background:${c}`,
        onclick: () => {
          setProjectColor(data, p.id, c);
          save();
          refresh();
        },
      }),
    ),
  );
  return [title, swatches];
}

/** Builds the Where I am / Next step fields. Used for new and edited checkpoints. */
function checkpointFields(where = "", next = "") {
  const whereEl = h("textarea", {
    class: "input textarea",
    rows: 3,
    placeholder: "What were you doing? What state is it in?",
  });
  whereEl.value = where;
  autoGrow(whereEl);
  const nextEl = h("input", {
    class: "input",
    placeholder: "The very next thing to do",
    value: next,
    maxlength: 300,
  });
  return { whereEl, nextEl };
}

/** The wide "Save a checkpoint" button (also the C key). Opens the dialog. */
function checkpointButton(p: Project): HTMLElement {
  return h(
    "button",
    { class: "btn checkpoint-open", "aria-keyshortcuts": "C", onclick: () => openCheckpointDialog(p) },
    "Save a checkpoint",
    h("span", { class: "hint" }, "C"),
  );
}

/** The checkpoint dialog; `pulse` is the element (CSS selector) that pulses once it is saved. */
export function openCheckpointDialog(p: Project, pulse = ".checkpoint-open") {
  const { whereEl, nextEl } = checkpointFields();
  const error = h("p", { class: "form-error", role: "alert" });

  const submit = () => {
    if (!whereEl.value.trim() && !nextEl.value.trim()) {
      error.textContent = "Write where you are, a next step, or both.";
      whereEl.focus();
      return;
    }
    addCheckpoint(data, p.id, whereEl.value, nextEl.value);
    data.settings.lastProjectId = p.id;
    save();
    dialog.close();
    refresh();
    fx.checkpointSaved(document.querySelector<HTMLElement>(pulse));
  };

  const dialog = h(
    "dialog",
    { class: "dialog checkpoint-dialog", "aria-label": "Save a checkpoint" },
    h(
      "form",
      {
        class: "checkpoint-form",
        onsubmit: (e: Event) => {
          e.preventDefault();
          submit();
        },
        onkeydown: (e: Event) => {
          const k = e as KeyboardEvent;
          if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) {
            k.preventDefault();
            submit();
          }
        },
        oninput: () => (error.textContent = ""),
      },
      h("h2", { class: "section-title" }, "Save a checkpoint"),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Where I am"), whereEl),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Next step"), nextEl),
      error,
      h(
        "div",
        { class: "row-end" },
        h("span", { class: "hint" }, "Ctrl+Enter save · Esc cancel"),
        h("button", { type: "button", class: "btn btn-ghost", onclick: () => dialog.close() }, "Cancel"),
        h("button", { type: "submit", class: "btn btn-primary" }, "Save checkpoint"),
      ),
    ),
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  whereEl.focus();
}

function history(p: Project): HTMLElement | null {
  if (p.checkpoints.length === 0) return null;
  const items = [...p.checkpoints].reverse();
  const details = h(
    "details",
    { class: "history", open: historyOpen },
    h("summary", { class: "section-title" }, `History (${items.length})`),
    h(
      "ol",
      { class: "history-list" },
      items.map((cp, i) => historyItem(p, cp, i === 0)),
    ),
  );
  details.addEventListener("toggle", () => (historyOpen = details.open));
  return details;
}

function historyItem(p: Project, cp: Checkpoint, isLatest: boolean): HTMLElement {
  const li = h(
    "li",
    { class: isLatest ? "history-item latest" : "history-item" },
    h(
      "div",
      { class: "history-meta" },
      h("time", { datetime: new Date(cp.at).toISOString(), title: new Date(cp.at).toLocaleString() }, formatWhen(cp.at)),
      cp.editedAt ? h("span", { class: "muted" }, " · edited") : null,
      isLatest ? h("button", { class: "btn btn-small btn-ghost", onclick: () => startEdit() }, "Edit") : null,
    ),
    cp.whereIAm ? h("p", { class: "history-where" }, cp.whereIAm) : null,
    cp.nextStep ? h("p", { class: "card-next" }, h("span", { class: "label" }, "Next"), " ", cp.nextStep) : null,
  );

  const startEdit = () => {
    const { whereEl, nextEl } = checkpointFields(cp.whereIAm, cp.nextStep);
    const error = h("p", { class: "form-error", role: "alert" });
    const commit = () => {
      try {
        editLatestCheckpoint(data, p.id, whereEl.value, nextEl.value);
        save();
        refresh();
      } catch (e) {
        error.textContent = (e as Error).message;
      }
    };
    const form = h(
      "form",
      {
        class: "history-edit",
        onsubmit: (e: Event) => {
          e.preventDefault();
          commit();
        },
        onkeydown: (e: Event) => {
          const k = e as KeyboardEvent;
          if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) {
            k.preventDefault();
            commit();
          }
          if (k.key === "Escape") refresh();
        },
      },
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Where I am"), whereEl),
      h("label", { class: "field" }, h("span", { class: "field-label" }, "Next step"), nextEl),
      error,
      h(
        "div",
        { class: "row-end" },
        h("button", { type: "button", class: "btn btn-ghost", onclick: () => refresh() }, "Cancel"),
        h("button", { type: "submit", class: "btn btn-primary" }, "Save changes"),
      ),
    );
    li.replaceChildren(form);
    whereEl.focus();
  };
  return li;
}

function formatWhen(t: number): string {
  const time = new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const ago = timeAgo(t);
  if (ago === "just now" || ago.endsWith("min ago") || ago.endsWith("h ago")) return `Today, ${time}`;
  if (ago === "yesterday") return `Yesterday, ${time}`;
  return `${new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, ${time}`;
}
