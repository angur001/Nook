import { confirmDialog, h, toast } from "../dom.ts";
import { activeProjects, addTask, clearCompletedToday, feedTreat, findProject, todayTasks } from "../model.ts";
import { cancelDrag, mountBasket } from "../fx/basket.ts";
import { dogEat } from "../fx/dog-host.ts";
import { sounds } from "../fx/sounds.ts";
import { LEAVE_EVENT } from "../router.ts";
import { topNav } from "./nav.ts";
import { focusQuiet, freshRewards, hasTaskText, taskRow, TODAY_CLEARED } from "./tasks.ts";
import { data, save } from "../store.ts";

/** Project picked for tasks added in Today; "" means no project. Kept while the app runs. */
let pick = "";

export function todayView(): HTMLElement {
  const main = h("main", { class: "page" });

  // The basket lives outside the redrawn part, so it remembers which treats it already shows.
  const basketBox = h("aside", { class: "today-basket", "aria-label": "Treats" });
  const basket = mountBasket(basketBox, {
    feed(treat) {
      if (!data.settings.showDog) return toast("The dog is hidden. You can show it in Settings.");
      if (!feedTreat(data, treat.id)) return;
      save();
      basket.set(data.treats);
      dogEat(treat.golden);
    },
  });
  // Clearing Today redraws the list after the last row slides away: wobble once its treat is in.
  let wobbleNext = false;
  const onCleared = () => (wobbleNext = true);
  document.addEventListener(TODAY_CLEARED, onCleared);
  window.addEventListener(
    LEAVE_EVENT,
    () => {
      document.removeEventListener(TODAY_CLEARED, onCleared);
      cancelDrag();
    },
    { once: true },
  );

  // Completed is folded each time Today opens, and stays as the user left it across redraws.
  let completedOpen = false;

  const draw = (focus?: string) => {
    const tasks = todayTasks(data);
    const openTasks = tasks.filter((t) => !t.done);
    const doneTasks = tasks.filter((t) => t.done);
    const open = openTasks.length;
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
          if (!hasTaskText(input.value)) return;
          addTask(data, pick || null, input.value, Date.now(), true);
          input.value = "";
          save();
          draw(".task-add input");
        },
      },
      select,
      input,
    );

    const completed = h(
      "details",
      { class: "done-section", open: completedOpen },
      h("summary", {}, `Completed (${doneTasks.length})`),
      h("ul", { class: "task-list" }, doneTasks.map((t) => taskRow(t, { mode: "today", redraw: draw }))),
      h(
        "div",
        { class: "row-end" },
        h(
          "button",
          {
            class: "btn btn-small btn-ghost clear-completed",
            onclick: async () => {
              const n = doneTasks.length;
              const ok = await confirmDialog(
                `Delete the ${n === 1 ? "completed task" : `${n} completed tasks`} for good? The basket keeps its treats.`,
                "Clear completed",
                true,
              );
              if (!ok) return;
              clearCompletedToday(data);
              save();
              draw(".task-add input");
            },
          },
          "Clear completed",
        ),
      ),
    );
    completed.addEventListener("toggle", () => (completedOpen = completed.open));

    main.replaceChildren(
      topNav("today"),
      h(
        "div",
        { class: "tab-head" },
        h("h1", { class: "project-title" }, "Today"),
        h("span", { class: "today-date muted" }, date),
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
                openTasks.length ? h("ul", { class: "task-list" }, openTasks.map((t) => taskRow(t, { mode: "today", redraw: draw }))) : null,
                doneTasks.length ? completed : null,
              ],
        ),
        basketBox,
      ),
    );
    // The landing sound only for a task that just earned its reward (re-ticking returns the treat
    // silently).
    const fresh = basket.set(data.treats).filter((t) => freshRewards.has(t.id));
    if (fresh.length) sounds.treat(fresh.some((t) => t.golden));
    freshRewards.clear();
    if (wobbleNext) {
      wobbleNext = false;
      basket.wobble();
    }
    if (focus) focusQuiet(main.querySelector<HTMLElement>(focus));
  };

  draw();
  return main;
}
