import { h } from "../dom.ts";
import { activeProjects, addTask, findProject, todayTasks } from "../model.ts";
import { topNav } from "./nav.ts";
import { taskRow } from "./tasks.ts";
import { data, save } from "../store.ts";

/** Project picked for tasks added in Today; "" means no project. Kept while the app runs. */
let pick = "";

export function todayView(): HTMLElement {
  const main = h("main", { class: "page page-narrow" });

  const draw = (focus?: string) => {
    const tasks = todayTasks(data);
    const open = tasks.filter((t) => !t.done).length;
    const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    // Keep a half-typed task (and the cursor) across redraws, e.g. after a completion animation.
    const previous = main.querySelector<HTMLInputElement>(".task-add input");
    const input = h("input", {
      class: "input",
      placeholder: "Add a task for today and press Enter",
      "aria-label": "New task for today",
      maxlength: 300,
    });
    if (previous) input.value = previous.value;
    if (previous && document.activeElement === previous && !focus) focus = ".task-add input";

    const p = findProject(data, pick);
    if (!p || p.archived) pick = "";
    const select = h(
      "select",
      { class: "input select", "aria-label": "Project for the new task", title: "Project" },
      h("option", { value: "" }, "No project"),
      activeProjects(data).map((x) => h("option", { value: x.id }, x.name)),
    );
    select.value = pick;
    select.addEventListener("change", () => (pick = select.value));

    const addForm = h(
      "form",
      {
        class: "task-add task-add-today",
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (!input.value.trim()) return;
          addTask(data, pick || null, input.value, Date.now(), true);
          input.value = "";
          save();
          draw(".task-add input");
        },
      },
      select,
      input,
    );

    main.replaceChildren(
      topNav("today"),
      h(
        "div",
        { class: "today-head" },
        h("h1", { class: "project-title" }, "Today"),
        h("p", { class: "muted" }, date),
      ),
      h(
        "div",
        { class: "card" },
        addForm,
        tasks.length === 0
          ? h(
              "div",
              { class: "empty empty-inline" },
              h("p", {}, "Nothing planned for today."),
              h("p", { class: "muted" }, "Add a task above, or click the sun next to a task in a project."),
            )
          : [
              h(
                "p",
                { class: "muted small today-count" },
                open === 0 ? "All done for today." : open === 1 ? "1 task left" : `${open} tasks left`,
              ),
              h("ul", { class: "task-list" }, tasks.map((t) => taskRow(t, { mode: "today", redraw: draw }))),
            ],
      ),
    );
    if (focus) main.querySelector<HTMLElement>(focus)?.focus();
  };

  draw();
  return main;
}
