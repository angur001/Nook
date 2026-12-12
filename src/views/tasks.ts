import { h } from "../dom.ts";
import { icon } from "../icons.ts";
import {
  addTask,
  completeTask,
  deleteTask,
  doneTasks,
  editTask,
  findProject,
  moveTask,
  openTasks,
  reopenTask,
  setBig,
  setToday,
  type Project,
  type Task,
} from "../model.ts";
import { go } from "../router.ts";
import { data, save } from "../store.ts";
import * as fx from "../fx/effects.ts";
import { createCheck } from "../fx/check.ts";
import { createRewards } from "../fx/rewards.ts";
import { dogSurprise } from "../fx/dog-host.ts";

/** Combo and surprise state for this session. */
const rewards = createRewards();

/** Tasks that just earned their reward: the jar plays the pebble sound only for these. */
export const freshRewards = new Set<string>();

/** Redraws the list that owns a row, then focuses `focus` (a CSS selector) if given. */
type Redraw = (focus?: string) => void;

export interface RowOptions {
  /** Project view: reorder, Today toggle and delete. Today view: project chip, sun to remove from Today, and delete. */
  mode: "project" | "today";
  index?: number;
  redraw: Redraw;
}

/** Fired on document when completing a task clears the Today list (the jar wobbles). */
export const TODAY_CLEARED = "nook:today-cleared";

/** Small toggle that marks a task as big (hold to complete, weightier reward). */
function bigToggle(t: Task, commit: (focus?: string) => void): HTMLElement {
  return h(
    "button",
    {
      class: t.big ? "icon-btn big-toggle on" : "icon-btn big-toggle",
      "aria-pressed": String(t.big),
      "aria-label": t.big ? `"${t.text}" is a big task (click to make it normal)` : `Mark "${t.text}" as a big task`,
      title: t.big ? "Big task: hold the checkbox to complete (click to make it normal)" : "Mark as a big task",
      onclick: () => {
        setBig(data, t.id, !t.big);
        commit(sel(t.id, ".big-toggle"));
      },
    },
    icon("stone"),
  );
}

const sel = (taskId: string, part: string) => `[data-task="${taskId}"] ${part}`;

/** Deletes straight away (no confirmation for tasks); focus goes to the add field. */
function removeTask(t: Task, commit: (focus?: string) => void) {
  deleteTask(data, t.id);
  commit(".task-add input");
}

export function taskRow(t: Task, opts: RowOptions): HTMLLIElement {
  const { mode, redraw } = opts;
  const commit = (focus?: string) => {
    save();
    redraw(focus);
  };

  const check = createCheck({
    label: t.text,
    big: t.big,
    checked: t.done,
    onToggle: () => {
      if (t.done) {
        reopenTask(data, t.id);
        return commit(sel(t.id, ".check"));
      }
      const { todayCleared, rewarded } = completeTask(data, t.id);
      save();
      // Re-ticking the same day earns nothing: no sound, no combo step, no surprise roll.
      const r = rewarded ? rewards.taskDone() : { step: 0, surprise: null };
      if (rewarded) freshRewards.add(t.id);
      // Show it ticked straight away, celebrate, then let the row slide to Done.
      check.setAttribute("aria-checked", "true");
      li.classList.add("done", "just-done");
      fx.taskCompleted(check, { big: t.big, step: r.step, rewarded });
      if (r.surprise) void dogSurprise(r.surprise);
      if (todayCleared) {
        fx.todayCleared();
        document.dispatchEvent(new Event(TODAY_CLEARED));
      }
        // Keep keyboard focus on the list: move it to the neighbouring task afterwards.
        const neighbour = (li.nextElementSibling ?? li.previousElementSibling) as HTMLElement | null;
        const focus = neighbour?.dataset.task ? sel(neighbour.dataset.task, ".check") : ".task-add input";
      fx.leaveRow(li, () => redraw(document.activeElement === check ? focus : undefined));
    },
  });

  const text = h("button", { class: "task-text", title: "Click to edit" }, t.text);
  text.addEventListener("click", () => startEdit());

  const startEdit = () => {
    const input = h("input", { class: "input input-inline", value: t.text, maxlength: 300, "aria-label": "Task text" });
    let finished = false;
    const finish = (save_: boolean) => {
      if (finished) return;
      finished = true;
      if (save_ && input.value.trim() && input.value.trim() !== t.text) {
        editTask(data, t.id, input.value);
        commit(sel(t.id, ".task-text"));
      } else redraw(sel(t.id, ".task-text"));
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    text.replaceWith(input);
    input.focus();
    input.select();
  };

  const extras: HTMLElement[] = [];
  if (!t.done) extras.push(bigToggle(t, commit));
  if (mode === "project") {
    if (!t.done) {
      extras.push(
        h(
          "button",
          {
            class: t.today ? "icon-btn sun on" : "icon-btn sun",
            "aria-pressed": String(t.today),
            "aria-label": t.today ? "Remove from Today" : "Add to Today",
            title: t.today ? "In Today (click to remove)" : "Add to Today",
            onclick: () => {
              setToday(data, t.id, !t.today);
              commit(sel(t.id, ".sun"));
            },
          },
          icon("sun"),
        ),
      );
    }
    extras.push(
      h(
        "button",
        {
          class: "icon-btn delete",
          "aria-label": `Delete "${t.text}"`,
          title: "Delete",
          onclick: () => removeTask(t, commit),
        },
        icon("close"),
      ),
    );
  } else {
    // Today: the project chip, the sun to take a project task out of Today (it stays in its
    // project), and delete. Loose tasks have no project, so delete is their only way out.
    const p = t.projectId === null ? undefined : findProject(data, t.projectId);
    if (p) {
      extras.push(
        h(
          "button",
          {
            class: "chip",
            style: `--project-color: ${p.color}`,
            title: `Open ${p.name}`,
            onclick: () => go({ name: "project", id: p.id }),
          },
          p.name,
        ),
      );
      if (!t.done) {
        extras.push(
          h(
            "button",
            {
              class: "icon-btn sun on",
              "aria-label": `Remove "${t.text}" from Today (it stays in ${p.name})`,
              title: "Remove from Today (keeps the task in its project)",
              onclick: () => {
                setToday(data, t.id, false);
                commit();
              },
            },
            icon("sun"),
          ),
        );
      }
    }
    extras.push(
      h(
        "button",
        {
          class: "icon-btn delete",
          "aria-label": `Delete "${t.text}"`,
          title: "Delete",
          onclick: () => removeTask(t, commit),
        },
        icon("close"),
      ),
    );
  }

  const draggable = mode === "project" && !t.done;
  const li = h(
    "li",
    { class: t.done ? "task done" : "task", draggable: draggable ? "true" : null },
    draggable ? h("span", { class: "grip", title: "Drag to reorder (or Alt+↑/↓)" }, icon("grip")) : null,
    check,
    text,
    extras,
  );
  li.dataset.task = t.id;

  if (draggable && opts.index !== undefined) {
    const index = opts.index;
    li.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        moveTask(data, t.id, index + (e.key === "ArrowUp" ? -1 : 1));
        const focused = (document.activeElement as HTMLElement | null)?.className.split(" ")[0];
        commit(sel(t.id, focused ? `.${focused}` : ".check"));
      }
    });
    li.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData("application/x-nook-task", t.id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", () => li.classList.remove("dragging"));
    li.addEventListener("dragover", (e) => {
      if (!e.dataTransfer?.types.includes("application/x-nook-task")) return;
      e.preventDefault();
      li.classList.add("drop-target");
    });
    li.addEventListener("dragleave", () => li.classList.remove("drop-target"));
    li.addEventListener("drop", (e) => {
      e.preventDefault();
      li.classList.remove("drop-target");
      const id = e.dataTransfer?.getData("application/x-nook-task");
      if (id && id !== t.id) {
        moveTask(data, id, index);
        commit();
      }
    });
  }
  return li;
}

/** Remembers whether the user opened a project's Done section. */
const doneOpen = new Set<string>();

/** The Tasks section of a project page. Redraws itself so other forms on the page keep their text. */
export function projectTasksSection(p: Project): HTMLElement {
  const section = h("section", { class: "tasks" });

  const draw: Redraw = (focus) => {
    const open = openTasks(data, p.id);
    const done = doneTasks(data, p.id);

    // A redraw can happen while the user types a new task (e.g. after a completion animation):
    // keep what they typed and where their cursor was.
    const previous = section.querySelector<HTMLInputElement>(".task-add input");
    const input = h("input", {
      class: "input",
      placeholder: "Add a task and press Enter",
      "aria-label": "New task",
      maxlength: 300,
    });
    if (previous) input.value = previous.value;
    if (previous && document.activeElement === previous && !focus) focus = ".task-add input";
    const addForm = h(
      "form",
      {
        class: "task-add",
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (!input.value.trim()) return;
          addTask(data, p.id, input.value);
          input.value = "";
          save();
          draw(".task-add input");
        },
      },
      input,
    );

    const details = h(
      "details",
      { class: "done-section", open: doneOpen.has(p.id) },
      h("summary", {}, `Done (${done.length})`),
      h("ul", { class: "task-list" }, done.map((t) => taskRow(t, { mode: "project", redraw: draw }))),
    );
    details.addEventListener("toggle", () => {
      if (details.open) doneOpen.add(p.id);
      else doneOpen.delete(p.id);
    });

    section.replaceChildren(
      h("h2", { class: "section-title" }, "Tasks"),
      addForm,
      open.length
        ? h("ul", { class: "task-list" }, open.map((t, i) => taskRow(t, { mode: "project", index: i, redraw: draw })))
        : h("p", { class: "muted small" }, "No open tasks."),
    );
    if (done.length) section.append(details);
    if (focus) section.querySelector<HTMLElement>(focus)?.focus();
  };

  draw();
  return section;
}
