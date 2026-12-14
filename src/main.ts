import "./styles.css";
import { confirmDialog, h, toast } from "./dom.ts";
import { route, setRenderer, type Route } from "./router.ts";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { EV, type CaptureAdd, type CaptureComplete, type CaptureResult } from "./bridge.ts";
import { addCheckpoint, addTask, effectiveShortcut, findTask } from "./model.ts";
import { completeWithRewards } from "./views/tasks.ts";
import { setupKeys } from "./keys.ts";
import {
  data,
  fxFromSettings,
  load,
  publishProjects,
  restoreBackup,
  save,
  saved,
  setSaveErrorHandler,
  type LoadResult,
} from "./store.ts";

import { archiveView } from "./views/archive.ts";
import { homeView } from "./views/home.ts";
import { projectView } from "./views/project.ts";
import { todayView } from "./views/today.ts";
import { msUntilMidnight } from "./model.ts";
import { configureFx, warmUpWhenIdle } from "./fx/sounds.ts";
import * as fx from "./fx/effects.ts";

import { settingsView } from "./views/settings.ts";
import { registerShortcut, shortcutState } from "./shortcut.ts";
import { scheduleReminder } from "./reminder.ts";
import { applyTheme } from "./theme.ts";
import { setupDog } from "./fx/dog-host.ts";

const app = document.getElementById("app")!;

function render(r: Route) {
  const view =
    r.name === "home"
      ? homeView()
      : r.name === "today"
        ? todayView()
        : r.name === "project"
          ? projectView(r.id)
          : r.name === "settings"
            ? settingsView()
            : archiveView();
  app.replaceChildren(view);
}

/** Shown when the data file exists but cannot be used. Nothing is ever written in this state. */
function unreadableView(result: Extract<LoadResult, { status: "unreadable" }>) {
  app.replaceChildren(
    h(
      "main",
      { class: "page page-narrow" },
      h("h1", { class: "project-title" }, "Nook couldn't read your data"),
      h("p", {}, "Your data file has not been changed. Nothing will be saved until this is sorted out."),
      h("p", { class: "muted" }, result.reason),
      h("p", { class: "muted" }, "File: ", h("code", {}, result.path)),
      result.backups.length > 0
        ? h(
            "div",
            { class: "card" },
            h("h2", { class: "section-title" }, "Restore a daily backup"),
            h("p", { class: "muted" }, "The current file will be kept next to it, renamed, so nothing is lost."),
            h(
              "ul",
              { class: "backup-list" },
              result.backups.map((name) =>
                h(
                  "li",
                  {},
                  h("span", {}, name.replace("nook-data-", "").replace(".json", "")),
                  h(
                    "button",
                    {
                      class: "btn btn-primary",
                      onclick: async () => {
                        if (!(await confirmDialog(`Restore the backup from ${name.slice(10, 20)}?`, "Restore"))) return;
                        try {
                          const r = await restoreBackup(name);
                          if (r.status === "ok") {
                            // Start over cleanly now that the data is readable.
                            location.reload();
                          } else unreadableView(r);
                        } catch (e) {
                          toast(String(e), "error");
                        }
                      },
                    },
                    "Restore",
                  ),
                ),
              ),
            ),
          )
        : h(
            "p",
            {},
            "There are no backups yet. You can open the file above in a text editor to repair it, then restart Nook.",
          ),
    ),
  );
}

/** Applies an entry from the quick capture window and reports back. */
function handleCapture(req: CaptureAdd) {
  let result: CaptureResult;
  try {
    if (!dataOk) throw new Error("Nook couldn't read its data file. Open Nook to fix it first.");
    if (req.kind === "checkpoint") addCheckpoint(data, req.projectId, req.whereIAm, req.nextStep);
    else addTask(data, req.projectId, req.text);
    if (req.projectId !== null) data.settings.lastProjectId = req.projectId;
    save();
    result = { requestId: req.requestId, ok: true };
    // Show the new entry, unless the user is on another project's page (keep any half-typed text there).
    const r = route();
    if (r.name !== "project" || r.id === req.projectId) render(r);
    // The capture window already played the chime; here the book just pulses if it's visible.
    if (req.kind === "checkpoint" && document.visibilityState === "visible") {
      const card =
        r.name === "home"
          ? document.querySelector<HTMLElement>(`.shelf-slot[data-id="${req.projectId}"]`)
          : r.name === "project"
            ? document.querySelector<HTMLElement>(".history[open] .history-item.latest") ??
              document.querySelector<HTMLElement>(".checkpoint-open")
            : null;
      if (card) fx.checkpointSaved(card, false);
    }
  } catch (e) {
    result = { requestId: req.requestId, ok: false, error: (e as Error).message };
  }
  void emit(EV.captureResult, result);
}

/** Ticks a task from the quick note window's list; the rewards run here, the pop plays there. */
function handleCaptureComplete(req: CaptureComplete) {
  let result: CaptureResult;
  try {
    if (!dataOk) throw new Error("Nook couldn't read its data file. Open Nook to fix it first.");
    const t = findTask(data, req.taskId);
    if (!t || t.done) throw new Error("That task is already done or gone.");
    const r = completeWithRewards(t.id);
    result = { requestId: req.requestId, ok: true, step: r.step, rewarded: r.rewarded };
    const now = route();
    if (now.name !== "project" || now.id === t.projectId) render(now);
  } catch (e) {
    result = { requestId: req.requestId, ok: false, error: (e as Error).message };
  }
  void emit(EV.captureResult, result);
}

let dataOk = false;

async function start() {
  setRenderer(render);
  setSaveErrorHandler((msg) => toast(msg, "error"));
  configureFx(fxFromSettings);

  // Listen before loading so a capture window that loads first is still answered.
  await listen(EV.captureReady, () => publishProjects());
  await listen<CaptureAdd>(EV.captureAdd, (e) => handleCapture(e.payload));
  await listen<CaptureComplete>(EV.captureComplete, (e) => handleCaptureComplete(e.payload));
  await listen(EV.quit, async () => {
    await saved();
    await invoke("quit_app");
  });

  try {
    const result = await load();
    dataOk = result.status === "ok";
    // Before the first render: the window is only shown after window_ready, so no light flash.
    await applyTheme(data.settings.theme);
    if (result.status === "unreadable") {
      unreadableView(result);
      void invoke("window_ready", { label: "main" });
      return;
    }
  } catch (e) {
    app.replaceChildren(h("main", { class: "page" }, h("p", {}, `Nook could not start: ${String(e)}`)));
    void invoke("window_ready", { label: "main" });
    return;
  }
  fx.applyMotionClass();
  render(route());
  setupKeys();
  const dogFooter = document.getElementById("dog")!;
  dogFooter.hidden = !data.settings.showDog;
  setupDog(dogFooter, { motionOK: fx.motionOK, surprisesOn: () => data.settings.surprisesOn });
  void invoke("window_ready", { label: "main" });

  void registerShortcut(effectiveShortcut(data.settings)).then((ok) => {
    if (!ok) console.warn(shortcutState.error);
  });
  // Only schedules anything if the user turned the reminder on.
  scheduleReminder();
  // The first tick of the session would otherwise pay for creating the audio context.
  warmUpWhenIdle();

  // Keep "updated 2 h ago" fresh without polling: re-render list views when the window comes back.
  const refreshIfList = () => {
    const r = route();
    const isList = r.name === "home" || r.name === "today" || r.name === "archive";
    if (isList && document.visibilityState === "visible") render(r);
  };
  window.addEventListener("focus", refreshIfList);
  document.addEventListener("visibilitychange", refreshIfList);

  // Tasks finished today leave the Today list at midnight. One timer per day, not a polling loop.
  const atMidnight = () => {
    refreshIfList();
    setTimeout(atMidnight, msUntilMidnight() + 1000);
  };
  setTimeout(atMidnight, msUntilMidnight() + 1000);
}

void start();
