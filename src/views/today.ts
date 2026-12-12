import { h } from "../dom.ts";
import { todayTasks } from "../model.ts";
import { topNav } from "./nav.ts";
import { taskRow } from "./tasks.ts";
import { data } from "../store.ts";

export function todayView(): HTMLElement {
  const main = h("main", { class: "page page-narrow" });

  const draw = (focus?: string) => {
    const tasks = todayTasks(data);
    const open = tasks.filter((t) => !t.done).length;
    const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    main.replaceChildren(
      topNav("today"),
      h(
        "div",
        { class: "today-head" },
        h("h1", { class: "project-title" }, "Today"),
        h("p", { class: "muted" }, date),
      ),
      tasks.length === 0
        ? h(
            "div",
            { class: "empty" },
            h("p", {}, "Nothing planned for today."),
            h("p", { class: "muted" }, "Open a project and click the sun next to a task to add it here."),
          )
        : h(
            "div",
            { class: "card" },
            h(
              "p",
              { class: "muted small today-count" },
              open === 0 ? "All done for today." : open === 1 ? "1 task left" : `${open} tasks left`,
            ),
            h("ul", { class: "task-list" }, tasks.map((t) => taskRow(t, { mode: "today", redraw: draw }))),
          ),
    );
    if (focus) main.querySelector<HTMLElement>(focus)?.focus();
  };

  draw();
  return main;
}
