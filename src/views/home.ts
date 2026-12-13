import { h } from "../dom.ts";
import {
  activeProjects,
  archivedProjects,
  createProject,
  latestNextStep,
  latestWhere,
  moveProject,
  openTaskCount,
  timeAgo,
  type Project,
} from "../model.ts";
import { go, refresh } from "../router.ts";
import { data, save } from "../store.ts";
import { topNav } from "./nav.ts";

export function homeView(): HTMLElement {
  const projects = activeProjects(data);
  const archivedCount = archivedProjects(data).length;

  const grid = h("div", { class: "card-grid" });
  const newCard = newProjectCard();

  return h(
    "main",
    { class: "page" },
    topNav(
      "projects",
      archivedCount > 0 &&
        h("button", { class: "btn btn-ghost", onclick: () => go({ name: "archive" }) }, `Archive (${archivedCount})`),
      h(
        "button",
        {
          class: "btn btn-primary",
          onclick: () => {
            newCard.hidden = false;
            newCard.querySelector("input")?.focus();
          },
        },
        "+ New project",
      ),
    ),
    h("div", { class: "tab-head" }, h("h1", { class: "project-title" }, "Projects")),
    projects.length === 0
      ? h(
          "div",
          { class: "empty" },
          h("p", {}, "No projects yet."),
          h("p", { class: "muted" }, "Create one, then save a checkpoint whenever you stop."),
        )
      : null,
    (grid.append(newCard, ...projects.map((p, i) => projectCard(p, i))), grid),
  );
}

function newProjectCard(): HTMLElement {
  const input = h("input", {
    class: "input",
    placeholder: "Project name",
    "aria-label": "Project name",
    maxlength: 80,
  });
  const card = h(
    "form",
    {
      class: "card card-new",
      hidden: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        const p = createProject(data, input.value);
        save();
        go({ name: "project", id: p.id });
      },
      onkeydown: (e: Event) => {
        if ((e as KeyboardEvent).key === "Escape") {
          input.value = "";
          card.hidden = true;
        }
      },
    },
    input,
    h(
      "div",
      { class: "row-end" },
      h("button", { type: "button", class: "btn btn-ghost", onclick: () => ((card.hidden = true), (input.value = "")) }, "Cancel"),
      h("button", { type: "submit", class: "btn btn-primary" }, "Create"),
    ),
  );
  return card;
}

function projectCard(p: Project, index: number): HTMLElement {
  const where = latestWhere(p);
  const next = latestNextStep(p);
  const open = openTaskCount(data, p.id);

  const card = h(
    "article",
    {
      class: "card project-card",
      tabindex: 0,
      draggable: "true",
      style: `--project-color: ${p.color}`,
      "aria-label": `${p.name}. Press Enter to open, Alt and arrow keys to reorder.`,
      onclick: () => go({ name: "project", id: p.id }),
      onkeydown: (e: Event) => {
        const k = e as KeyboardEvent;
        if (k.key === "Enter") go({ name: "project", id: p.id });
        if (k.altKey && (k.key === "ArrowLeft" || k.key === "ArrowUp" || k.key === "ArrowRight" || k.key === "ArrowDown")) {
          k.preventDefault();
          const delta = k.key === "ArrowLeft" || k.key === "ArrowUp" ? -1 : 1;
          moveProject(data, p.id, index + delta);
          save();
          refresh();
          document.querySelector<HTMLElement>(`[data-id="${p.id}"]`)?.focus();
        }
      },
      ondragstart: (e: Event) => {
        const d = e as DragEvent;
        d.dataTransfer?.setData("text/plain", p.id);
        if (d.dataTransfer) d.dataTransfer.effectAllowed = "move";
        card.classList.add("dragging");
      },
      ondragend: () => card.classList.remove("dragging"),
      ondragover: (e: Event) => {
        e.preventDefault();
        card.classList.add("drop-target");
      },
      ondragleave: () => card.classList.remove("drop-target"),
      ondrop: (e: Event) => {
        e.preventDefault();
        card.classList.remove("drop-target");
        const id = (e as DragEvent).dataTransfer?.getData("text/plain");
        if (id && id !== p.id) {
          moveProject(data, id, index);
          save();
          refresh();
        }
      },
    },
    h(
      "div",
      { class: "card-head" },
      h("h2", { class: "card-title" }, p.name),
      h("span", { class: "card-time", title: new Date(p.updatedAt).toLocaleString() }, timeAgo(p.updatedAt)),
    ),
    // "Now" and "Next" get the same pill, so where you stopped reads as clearly as what comes next.
    where || next
      ? h(
          "div",
          { class: "card-summary" },
          where ? [h("span", { class: "label label-now" }, "Now"), h("p", { class: "card-where" }, where.whereIAm)] : null,
          next ? [h("span", { class: "label" }, "Next"), h("p", { class: "card-next" }, next)] : null,
        )
      : h("p", { class: "card-where muted" }, "No checkpoint yet."),
    h("p", { class: "card-tasks muted" }, open === 0 ? "No open tasks" : open === 1 ? "1 open task" : `${open} open tasks`),
  );
  card.dataset.id = p.id;
  return card;
}
