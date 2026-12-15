// Main window keyboard shortcuts (SPEC 4.7). The list shown in Settings → About comes from here.
// Single-letter keys only apply when no text field has focus and no dialog is open.
import { go, route } from "./router.ts";
import { focusQuiet } from "./views/tasks.ts";

export const MAIN_KEYS: [string, string][] = [
  ["Ctrl+1 / Ctrl+2 / Ctrl+3", "Projects / Today / Settings"],
  ["N", "Add a task (Projects, project page, Today)"],
  ["C", "Save a checkpoint (project page)"],
  ["← →", "Move between books on the shelf (Enter opens one)"],
  ["↑ ↓", "Move between tasks"],
  ["Space", "Tick the focused task (hold for a big task)"],
  ["Enter or Space (treat basket)", "Feed the dog a treat (Today)"],
  ["Alt+↑ / Alt+↓", "Reorder tasks (books: Alt+← / Alt+→)"],
  ["E or F2", "Edit the focused task / rename the project"],
  ["Delete", "Delete the focused task"],
  ["Esc", "Close a dialog or cancel an edit"],
  ["?", "Show this list"],
];

export const CAPTURE_KEYS: [string, string][] = [
  ["Ctrl+1 / Ctrl+2", "Checkpoint / Task"],
  ["Ctrl+P", "Pick the project (↑ ↓)"],
  ["↓ from the last field", "Move into the open tasks"],
  ["Space", "Tick the focused task (hold for a big task)"],
  ["Enter (one-line field)", "Save and stay open"],
  ["Ctrl+Enter", "Save and close"],
  ["Esc", "Close"],
  ["!big at the start", "Make the new task big"],
];

const typing = (el: Element | null) =>
  !!el && (el.matches("input, textarea, select, [contenteditable]") || !!el.closest("dialog[open]"));

const visible = (el: HTMLElement) => el.offsetParent !== null;

/** Moves focus among the task checkboxes. (Books on the shelf move with Left / Right, in home.ts.) */
function moveFocus(delta: number): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (active?.closest(".book")) return false;
  const items = [...document.querySelectorAll<HTMLElement>("li.task .check")].filter(visible);
  if (!items.length) return false;
  const current = active?.closest("li.task")?.querySelector<HTMLElement>(".check");
  const at = current ? items.indexOf(current) : -1;
  const next = at < 0 ? (delta > 0 ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, at + delta));
  focusQuiet(items[next]);
  return true;
}

export function setupKeys() {
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.altKey && !e.shiftKey && ["1", "2", "3"].includes(e.key) && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      go({ name: e.key === "1" ? "home" : e.key === "2" ? "today" : "settings" });
      return;
    }
    const active = document.activeElement;
    if (ctrl || e.altKey || typing(active)) return;
    const row = active?.closest<HTMLElement>("li.task");
    const r = route();
    const handled = (() => {
      switch (e.key) {
        case "n":
        case "N": {
          const input = document.querySelector<HTMLElement>(".task-add input");
          focusQuiet(input);
          return !!input;
        }
        case "c":
        case "C": {
          const btn = document.querySelector<HTMLElement>(".checkpoint-open");
          btn?.click();
          return !!btn;
        }
        case "ArrowDown":
          return moveFocus(1);
        case "ArrowUp":
          return moveFocus(-1);
        case "e":
        case "E":
        case "F2":
          if (row) {
            row.querySelector<HTMLElement>(".task-text")?.click();
            return true;
          }
          if (r.name === "project") {
            document.querySelector<HTMLElement>(".project-title")?.click();
            return true;
          }
          return false;
        case "Delete":
          if (!row) return false;
          row.querySelector<HTMLElement>(".delete")?.click();
          return true;
        case "?":
          if (r.name !== "settings") go({ name: "settings" });
          focusQuiet(document.getElementById("about"));
          return true;
      }
      return false;
    })();
    if (handled) e.preventDefault();
  });
}
