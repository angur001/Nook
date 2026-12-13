// Projects tab: a bookshelf (docs/bookshelf-spec.md). One book per active project; the selected one
// opens below the shelf with its latest checkpoint and its tasks.
import { h } from "../dom.ts";
import {
  activeProjects,
  archivedProjects,
  bookSize,
  createProject,
  findProject,
  latestNextStep,
  latestWhere,
  moveProject,
  shelfSelection,
  spineInk,
  spineStyle,
  timeAgo,
  type Project,
} from "../model.ts";
import { go, refresh } from "../router.ts";
import { data, save } from "../store.ts";
import { motionOK } from "../fx/effects.ts";
import { spineArt } from "../fx/spine.ts";
import { topNav } from "./nav.ts";
import { projectTasksSection } from "./tasks.ts";
import { openCheckpointDialog } from "./project.ts";

const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
const EASE_POP = "cubic-bezier(.34,1.45,.64,1)";

/** A pixel spine in the project colour; the name sits between its top and bottom decorations. */
function spine(p: Project, size: { width: number; height: number }): HTMLElement {
  const art = spineArt(p.color, spineStyle(p.id), size.width, size.height);
  return h(
    "span",
    { class: `spine ink-${spineInk(p.color)}` },
    art.canvas,
    h("span", { class: "spine-name", style: `top:${art.nameTop}px;bottom:${art.nameBottom}px` }, h("span", {}, p.name)),
  );
}

/** The open book, kept across redraws (tab changes, window focus). */
let selectedId: string | null = null;
/** Books drop in once per app start, not on every tab change. */
let shelfShown = false;
/** A project just created: its book drops into place on the next draw. */
let dropNew: string | null = null;

export function homeView(): HTMLElement {
  const projects = activeProjects(data);
  const archivedCount = archivedProjects(data).length;
  if (!selectedId || !projects.some((p) => p.id === selectedId)) selectedId = shelfSelection(data);

  // A redraw (window focus, quick capture) must not lose a task being typed in the open book.
  const prevInput = document.querySelector<HTMLInputElement>(".open-book .task-add input");
  const kept = prevInput && { value: prevInput.value, focused: document.activeElement === prevInput, project: selectedId };

  const shelf = h("div", { class: "shelf", role: "group", "aria-label": "Projects" });
  const openBook = h("section", { class: "open-book", "aria-label": "Open project" });
  let run = 0;

  const books = projects.map((p, i) => bookSlot(p, i));
  const addSlot = h(
    "div",
    { class: "shelf-slot" },
    h("button", { class: "add-book", "aria-label": "New project", title: "New project", onclick: newProjectDialog }, "+"),
  );
  shelf.append(...books.map((b) => b.slot), addSlot);

  function bookSlot(p: Project, index: number) {
    const size = bookSize(p.id);
    const next = latestNextStep(p);
    const button = h(
      "button",
      {
        class: "book",
        "aria-pressed": String(p.id === selectedId),
        "aria-label": `${p.name}. Alt and arrow keys to reorder.`,
        tabindex: p.id === selectedId ? 0 : -1,
        onclick: () => void select(p.id),
        onkeydown: (e: Event) => {
          const k = e as KeyboardEvent;
          const back = k.key === "ArrowLeft" || k.key === "ArrowUp";
          const fwd = k.key === "ArrowRight" || k.key === "ArrowDown";
          if (k.altKey && (back || fwd)) {
            k.preventDefault();
            moveProject(data, p.id, index + (back ? -1 : 1));
            save();
            refresh();
            document.querySelector<HTMLElement>(`.book[data-id="${p.id}"]`)?.focus();
            return;
          }
          if (k.key !== "ArrowLeft" && k.key !== "ArrowRight") return;
          k.preventDefault();
          const n = (index + (k.key === "ArrowRight" ? 1 : -1) + books.length) % books.length;
          books.forEach((b, j) => (b.button.tabIndex = j === n ? 0 : -1));
          books[n].button.focus();
        },
      },
      spine(p, size),
    );
    button.dataset.id = p.id;
    const slot = h(
      "div",
      {
        class: "shelf-slot",
        draggable: "true",
        ondragstart: (e: Event) => {
          const d = e as DragEvent;
          d.dataTransfer?.setData("text/plain", p.id);
          if (d.dataTransfer) d.dataTransfer.effectAllowed = "move";
          slot.classList.add("dragging");
        },
        ondragend: () => slot.classList.remove("dragging"),
        ondragover: (e: Event) => {
          e.preventDefault();
          slot.classList.add("drop-target");
        },
        ondragleave: () => slot.classList.remove("drop-target"),
        ondrop: (e: Event) => {
          e.preventDefault();
          slot.classList.remove("drop-target");
          const id = (e as DragEvent).dataTransfer?.getData("text/plain");
          if (id && id !== p.id) {
            moveProject(data, id, index);
            save();
            refresh();
          }
        },
      },
      button,
      next ? h("span", { class: "book-tag", "aria-hidden": "true", style: `--tag-bottom:${size.height + 22}px` }, `Next: ${next}`) : null,
    );
    slot.dataset.id = p.id;
    return { slot, button };
  }

  /**
   * Opens a book. Clicking quickly between books: the last click wins, nothing queues.
   * Clicking the selected book again (or Enter/Space on it) opens its project.
   */
  async function select(id: string) {
    if (id === selectedId && openBook.childElementCount) return go({ name: "project", id });
    selectedId = id;
    data.settings.shelfProjectId = id;
    save();
    const mine = ++run;
    for (const b of books) {
      const on = b.button.dataset.id === id;
      b.button.setAttribute("aria-pressed", String(on));
      b.button.tabIndex = on ? 0 : -1;
    }
    for (const page of openBook.children) page.getAnimations().forEach((a) => a.cancel());
    const pages = [...openBook.children];
    if (motionOK() && pages.length) {
      const outs = pages.map((x) => x.animate({ opacity: [1, 0] }, { duration: 90, fill: "forwards" }));
      await Promise.all(outs.map((a) => a.finished.catch(() => {})));
      if (mine !== run) return;
    }
    fillBook();
    if (motionOK())
      for (const page of openBook.children)
        page.animate({ opacity: [0, 1], transform: ["translateY(8px)", "none"] }, { duration: 220, easing: EASE_OUT });
  }

  function fillBook() {
    const p = selectedId ? findProject(data, selectedId) : undefined;
    if (!p) {
      openBook.replaceChildren();
      return;
    }
    const where = latestWhere(p);
    const next = latestNextStep(p);
    const left = h(
      "div",
      { class: "book-page" },
      h("h2", { class: "book-title" }, p.name),
      // Now and Next are written on the page, on ruled lines.
      where || next
        ? h(
            "div",
            { class: "book-notes" },
            where ? h("p", { class: "book-note now" }, h("b", {}, "Now"), where.whereIAm) : null,
            next ? h("p", { class: "book-note next" }, h("b", {}, "Next"), next) : null,
          )
        : h("p", { class: "muted" }, "No checkpoint yet."),
      h("p", { class: "muted small", title: new Date(p.updatedAt).toLocaleString() }, `Updated ${timeAgo(p.updatedAt)}`),
      h(
        "div",
        { class: "book-actions" },
        h("button", { class: "btn book-checkpoint", onclick: () => openCheckpointDialog(p, ".book-checkpoint") }, "+ Checkpoint"),
        h("button", { class: "btn btn-ghost", onclick: () => go({ name: "project", id: p.id }) }, "Open project"),
      ),
    );
    const right = h("div", { class: "book-page" }, projectTasksSection(p));
    // The cover is the project colour; the pages (with their bookmark) fade when switching books.
    openBook.style.setProperty("--cover", p.color);
    openBook.replaceChildren(h("div", { class: "book-pages" }, left, right, h("span", { class: "book-ribbon", "aria-hidden": "true" })));
  }

  fillBook();
  if (kept && kept.project === selectedId) {
    const input = openBook.querySelector<HTMLInputElement>(".task-add input");
    if (input) {
      input.value = kept.value;
      if (kept.focused) queueMicrotask(() => input.focus({ preventScroll: true }));
    }
  }

  // Drop-ins run once the view is in the page (the router inserts it right after this returns).
  const firstShow = !shelfShown;
  shelfShown = true;
  const justAdded = dropNew;
  dropNew = null;
  if (motionOK() && (firstShow || justAdded)) {
    queueMicrotask(() => {
      const drop = (el: Element, delay: number) =>
        el.animate(
          { opacity: [0, 1], transform: ["translateY(-24px)", "none"] },
          { duration: 320, delay, easing: EASE_POP, fill: "backwards" },
        );
      if (firstShow) books.forEach((b, i) => drop(b.slot, i * 40));
      else books.filter((b) => b.button.dataset.id === justAdded).forEach((b) => drop(b.slot, 0));
    });
  }

  return h(
    "main",
    { class: "page page-shelf" },
    topNav(
      "projects",
      archivedCount > 0 &&
        h("button", { class: "btn btn-ghost", onclick: () => go({ name: "archive" }) }, `Archive (${archivedCount})`),
    ),
    h("div", { class: "tab-head" }, h("h1", { class: "project-title" }, "Projects")),
    shelf,
    projects.length ? openBook : h("p", { class: "muted shelf-empty" }, "Add your first project"),
  );
}

/** Asks for a name; the new book drops onto the shelf and opens. */
function newProjectDialog() {
  const input = h("input", { class: "input", placeholder: "Project name", "aria-label": "Project name", maxlength: 80 });
  const dialog = h(
    "dialog",
    { class: "dialog new-project-dialog", "aria-label": "New project" },
    h(
      "form",
      {
        class: "checkpoint-form",
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (!input.value.trim()) return input.focus();
          const p = createProject(data, input.value);
          data.settings.shelfProjectId = p.id;
          selectedId = p.id;
          dropNew = p.id;
          save();
          dialog.close();
          refresh();
        },
      },
      h("h2", { class: "section-title" }, "New project"),
      input,
      h(
        "div",
        { class: "row-end" },
        h("button", { type: "button", class: "btn btn-ghost", onclick: () => dialog.close() }, "Cancel"),
        h("button", { type: "submit", class: "btn btn-primary" }, "Create"),
      ),
    ),
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  input.focus();
}
