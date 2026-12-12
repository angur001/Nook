// Task checkbox. Big tasks must be held to complete (mouse, Space or Enter); releasing early
// cancels. Unticking is always one click. Looks come from styles.css (.check, .check.big,
// .check.holding), rewards from effects.ts.
import { h } from "../dom.ts";
import { icon } from "../icons.ts";

export const HOLD_MS = 600;

interface Options {
  label: string;
  big: boolean;
  checked: boolean;
  /** Called once the box is ticked (after the hold for a big task) or unticked. */
  onToggle: () => void;
}

export function createCheck({ label, big, checked, onToggle }: Options): HTMLButtonElement {
  const box = h(
    "button",
    {
      type: "button",
      class: big ? "check big" : "check",
      role: "checkbox",
      "aria-checked": String(checked),
      "aria-label": checked ? `Mark "${label}" as not done` : big ? `Complete "${label}" (big task: hold)` : `Complete "${label}"`,
      title: big && !checked ? "Big task: hold to complete" : null,
    },
    icon("check"),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  let justHeld = false;

  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    box.classList.remove("holding");
  };
  const start = () => {
    justHeld = false;
    if (!big || checked || timer !== undefined) return;
    box.classList.add("holding");
    timer = setTimeout(() => {
      cancel();
      justHeld = true;
      checked = true;
      onToggle();
    }, HOLD_MS);
  };
  const isKey = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";

  box.addEventListener("pointerdown", (e) => e.button === 0 && start());
  box.addEventListener("keydown", (e) => {
    if (!big || checked || !isKey(e)) return;
    e.preventDefault(); // a short press must not tick it
    if (!e.repeat) start();
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel", "keyup", "blur"]) box.addEventListener(type, cancel);
  box.addEventListener("click", () => {
    if (justHeld) justHeld = false; // the release after a hold
    else if (!big || checked) {
      checked = !checked;
      onToggle();
    }
  });
  return box;
}
