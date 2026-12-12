import { h } from "../dom.ts";
import { activeProjects, addTask, findProject, jarPebbles, todayTasks } from "../model.ts";
import { mountJar } from "../fx/jar.ts";
import { motionOK } from "../fx/effects.ts";
import { sounds } from "../fx/sounds.ts";
import { LEAVE_EVENT } from "../router.ts";
import { topNav } from "./nav.ts";
import { freshRewards, taskRow, TODAY_CLEARED } from "./tasks.ts";
import { data, save } from "../store.ts";

/** Project picked for tasks added in Today; "" means no project. Kept while the app runs. */
let pick = "";

export function todayView(): HTMLElement {
  const main = h("main", { class: "page page-narrow" });

  // The jar lives outside the redrawn part, so it remembers which pebbles it already shows.
  const jarBox = h("aside", { class: "today-jar" });
  const jar = mountJar(jarBox, motionOK);
  // Clearing Today redraws the list after the last row slides away: wobble once its pebble is in.
  let wobbleNext = false;
  const onCleared = () => (wobbleNext = true);
  document.addEventListener(TODAY_CLEARED, onCleared);
  window.addEventListener(LEAVE_EVENT, () => document.removeEventListener(TODAY_CLEARED, onCleared), { once: true });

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
        { class: "today-body" },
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
        jarBox,
      ),
    );
    // One pebble per task finished today. The pebble sound only for a task that just earned its
    // reward (re-ticking restores the pebble silently).
    const dropped = jar.set(jarPebbles(data));
    if (dropped.some((id) => freshRewards.has(id))) sounds.pebble();
    freshRewards.clear();
    if (wobbleNext) {
      wobbleNext = false;
      jar.wobble();
    }
    if (focus) main.querySelector<HTMLElement>(focus)?.focus();
  };

  draw();
  return main;
}
