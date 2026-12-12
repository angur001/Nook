// Daily reminder: one notification a day at the chosen time, only while Nook is running,
// skipped if the time was missed. Nothing is scheduled while the reminder is off.
import { invoke } from "@tauri-apps/api/core";
import { localDate, nextReminderAt, shouldRemind } from "./model.ts";
import { data, save } from "./store.ts";

// The wait is split into steps of at most 15 minutes and re-checked against the wall clock,
// because timers can drift while the computer sleeps. This is one short timer, not a polling
// loop, and it only exists while the reminder is on.
const STEP_MS = 15 * 60_000;
let timer: ReturnType<typeof setTimeout> | undefined;

/** (Re)plans the next reminder from the current settings. Call after any reminder setting changes. */
export function scheduleReminder() {
  clearTimeout(timer);
  timer = undefined;
  if (!data.settings.reminderOn) return;
  arm(nextReminderAt(data.settings.reminderTime));
}

function arm(dueAt: number) {
  const wait = Math.max(0, Math.min(dueAt - Date.now(), STEP_MS));
  timer = setTimeout(() => {
    const now = Date.now();
    if (now < dueAt) return arm(dueAt);
    if (shouldRemind(data, dueAt, now)) {
      data.remindedOn = localDate(dueAt);
      save();
      invoke("notify_reminder").catch((e) => console.warn(e));
    }
    scheduleReminder();
  }, wait);
}
