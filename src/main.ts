import "./styles.css";
import { confirmDialog, h, toast } from "./dom.ts";
import { route, setRenderer, type Route } from "./router.ts";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { EV, type CaptureAdd, type CaptureResult } from "./bridge.ts";
import { addCheckpoint, addTask, effectiveShortcut } from "./model.ts";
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
import { configureFx } from "./sound.ts";
import * as fx from "./effects.ts";

import { settingsView } from "./views/settings.ts";
import { registerShortcut, shortcutState } from "./shortcut.ts";
import { scheduleReminder } from "./reminder.ts";
import { applyTheme } from "./theme.ts";
import { mountDog } from "./dog.ts";
import { dogIdleLoop } from "./dog-idle.ts";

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
    // The capture window already played the chime; here the card just pulses if it's visible.
    if (req.kind === "checkpoint" && document.visibilityState === "visible") {
      const card =
        r.name === "home"
          ? document.querySelector<HTMLElement>(`.project-card[data-id="${req.projectId}"]`)
          : r.name === "project"
            ? document.querySelector<HTMLElement>(".history-item.latest")
            : null;
      if (card) fx.checkpointSaved(card, false);
    }
  } catch (e) {
    result = { requestId: req.requestId, ok: false, error: (e as Error).message };
  }
  void emit(EV.captureResult, result);
}

let dataOk = false;

const DOG_IDLE_MS = 20_000;
const DOG_FPS = 4;

/** Mounts the dog once; Settings shows or hides its footer. */
function dog() {
  const footer = document.getElementById("dog")!;
  footer.hidden = !data.settings.showDog;
  // Wakes only when animations are allowed (app setting and system "reduce motion").
  const button = mountDog(footer, fx.motionOK);
  // Never in the Tab order, and a click doesn't pull focus out of a field being typed in.
  button.tabIndex = -1;
  button.addEventListener("mousedown", (e) => e.preventDefault());

  // The sleeping loop runs from a slow timer (see dog-idle.ts), and only while someone is around:
  // not when Nook isn't the active window, after DOG_IDLE_MS without input, when the dog is hidden,
  // or when animations are off.
  const svg = button.querySelector("svg")!;
  const loop = dogIdleLoop(svg, DOG_FPS);
  button.addEventListener("click", () => {
    if (svg.classList.contains("awake")) loop.clear(); // hand the pose to the CSS wake-up at once
  });
  let idle = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = () => {
    const motion = fx.motionOK();
    if (!motion) loop.clear();
    loop.set(motion && !idle && !footer.hidden && document.hasFocus());
  };
  const active = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      idle = true;
      update();
    }, DOG_IDLE_MS);
    if (idle) {
      idle = false;
      update();
    }
  };
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel"]) {
    window.addEventListener(type, active, { passive: true, capture: true });
  }
  window.addEventListener("focus", () => (active(), update()));
  window.addEventListener("blur", update);
  // Settings hides the footer or turns animations off (the no-motion class): follow both.
  const watch = new MutationObserver(update);
  watch.observe(footer, { attributes: true, attributeFilter: ["hidden"] });
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  active();
  update();
}

async function start() {
  setRenderer(render);
  setSaveErrorHandler((msg) => toast(msg, "error"));
  configureFx(fxFromSettings);

  // Listen before loading so a capture window that loads first is still answered.
  await listen(EV.captureReady, () => publishProjects());
  await listen<CaptureAdd>(EV.captureAdd, (e) => handleCapture(e.payload));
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
  dog();
  void invoke("window_ready", { label: "main" });

  void registerShortcut(effectiveShortcut(data.settings)).then((ok) => {
    if (!ok) console.warn(shortcutState.error);
  });
  // Only schedules anything if the user turned the reminder on.
  scheduleReminder();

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
