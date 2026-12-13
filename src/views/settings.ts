import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { CAPTURE_KEYS, MAIN_KEYS } from "../keys.ts";
import { h, toast } from "../dom.ts";
import * as fx from "../fx/effects.ts";
import { DEFAULT_SHORTCUT, effectiveShortcut, localDate, shortcutFromKey, type Theme } from "../model.ts";
import { scheduleReminder } from "../reminder.ts";
import { LEAVE_EVENT } from "../router.ts";
import { clearShortcut, registerShortcut, shortcutState } from "../shortcut.ts";
import { sounds } from "../fx/sounds.ts";
import { data, dataFolder, save, saved } from "../store.ts";
import { applyTheme } from "../theme.ts";
import { topNav } from "./nav.ts";

export function settingsView(): HTMLElement {
  return h(
    "main",
    { class: "page" },
    topNav("settings"),
    h("div", { class: "tab-head" }, h("h1", { class: "project-title" }, "Settings")),
    appearanceSection(),
    soundSection(),
    shortcutSection(),
    reminderSection(),
    startupSection(),
    dataSection(),
    aboutSection(),
  );
}

// ---------- Building blocks ----------

function section(title: string, ...children: (Node | null)[]): HTMLElement {
  return h("section", { class: "card settings-section" }, h("h2", { class: "section-title" }, title), ...children);
}

/** A labelled on/off switch. `onChange` may return false to undo the change. */
function switchRow(
  label: string,
  description: string | null,
  checked: boolean,
  onChange: (on: boolean) => void | boolean | Promise<void | boolean>,
): { row: HTMLElement; set: (on: boolean) => void } {
  const btn = h("button", { class: "switch", role: "switch", "aria-checked": String(checked), "aria-label": label }, h("span", { class: "knob" }));
  const set = (on: boolean) => btn.setAttribute("aria-checked", String(on));
  btn.addEventListener("click", async () => {
    const on = btn.getAttribute("aria-checked") !== "true";
    set(on);
    if ((await onChange(on)) === false) set(!on);
  });
  const row = h(
    "div",
    { class: "setting" },
    h("div", { class: "setting-text" }, h("div", { class: "setting-label" }, label), description ? h("p", { class: "muted small" }, description) : null),
    btn,
  );
  return { row, set };
}

function row(label: string, description: string | null, control: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "setting" },
    h("div", { class: "setting-text" }, h("div", { class: "setting-label" }, label), description ? h("p", { class: "muted small" }, description) : null),
    control,
  );
}

// ---------- Appearance ----------

function appearanceSection(): HTMLElement {
  const s = data.settings;
  const choice = (value: Theme, label: string) => {
    const input = h("input", { type: "radio", name: "theme", value, checked: s.theme === value });
    input.addEventListener("change", () => {
      s.theme = value;
      void applyTheme(value);
      save(); // also tells the quick capture window
    });
    return h("label", { class: "seg" }, input, h("span", {}, label));
  };
  const group = h(
    "div",
    { class: "segmented", role: "radiogroup", "aria-label": "Theme" },
    choice("system", "Match system"),
    choice("light", "Light"),
    choice("dark", "Dark"),
  );
  const dog = switchRow("Sleeping dog", "A little dog naps at the bottom of the window. Click it to wake it up.", s.showDog, (on) => {
    s.showDog = on;
    document.getElementById("dog")!.hidden = !on;
    save();
  });
  const surprises = switchRow(
    "Dog surprises",
    "Now and then, finishing a task makes the dog do a little trick. Needs the dog and animations on.",
    s.surprisesOn,
    (on) => {
      s.surprisesOn = on;
      save();
    },
  );
  return section(
    "Appearance",
    row("Theme", "Match system follows your computer's light or dark mode.", group),
    dog.row,
    surprises.row,
  );
}

// ---------- Sound and animation ----------

function soundSection(): HTMLElement {
  const s = data.settings;
  const volume = h("input", {
    type: "range",
    class: "range",
    min: 0,
    max: 100,
    step: 5,
    value: Math.round(s.volume * 100),
    "aria-label": "Volume",
    disabled: !s.soundOn,
  });
  volume.addEventListener("input", () => (s.volume = Number(volume.value) / 100));
  volume.addEventListener("change", () => {
    save();
    sounds.checkpoint();
  });

  const sound = switchRow("Sounds", "A soft pop, chime or melody when you finish things.", s.soundOn, (on) => {
    s.soundOn = on;
    volume.disabled = !on;
    save();
    if (on) sounds.checkpoint();
  });

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const anim = switchRow(
    "Animations",
    reduced
      ? "Your system asks for reduced motion, so Nook keeps animations off whatever this says."
      : "Confetti, pulses and the little celebration. Nook also follows your system's \"reduce motion\" setting.",
    s.animationsOn,
    (on) => {
      s.animationsOn = on;
      fx.applyMotionClass();
      save();
    },
  );

  return section("Sound and animation", sound.row, row("Volume", null, volume), anim.row);
}

// ---------- Quick capture shortcut ----------

function shortcutSection(): HTMLElement {
  const s = data.settings;
  const kbd = h("kbd", { class: "kbd" }, effectiveShortcut(s));
  const status = h("p", { class: "small" });
  const changeBtn = h("button", { class: "btn" }, "Change");
  const resetBtn = h("button", { class: "btn btn-ghost" }, "Reset");
  let recording = false;

  const showStatus = (message?: string, isError = false) => {
    const error = message ?? shortcutState.error;
    status.textContent = error ?? "Works from any app while Nook is running (also from the tray).";
    status.className = error || isError ? "small form-error" : "small muted";
    resetBtn.hidden = s.shortcut === null;
  };

  const stopRecording = () => {
    recording = false;
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener(LEAVE_EVENT, onLeave);
    kbd.textContent = effectiveShortcut(s);
    kbd.classList.remove("recording");
    changeBtn.textContent = "Change";
  };

  const apply = async (shortcut: string) => {
    stopRecording();
    if (await registerShortcut(shortcut)) {
      s.shortcut = shortcut === DEFAULT_SHORTCUT ? null : shortcut;
      save();
      kbd.textContent = shortcut;
      showStatus();
    } else {
      const why = shortcutState.error;
      // Put the previous shortcut back.
      await registerShortcut(effectiveShortcut(s));
      showStatus(why ?? "That shortcut could not be used.", true);
    }
  };

  const cancel = async () => {
    stopRecording();
    await registerShortcut(effectiveShortcut(s));
    showStatus();
  };

  const onKey = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return void cancel();
    const result = shortcutFromKey(e);
    if (result === null) return;
    if (result === "needs-modifier") return showStatus("Hold Ctrl, Alt or Super together with the key.", true);
    void apply(result);
  };
  const onLeave = () => void cancel();

  changeBtn.addEventListener("click", async () => {
    if (recording) return cancel();
    recording = true;
    // Free the current shortcut so pressing it again can be recorded.
    await clearShortcut();
    kbd.textContent = "Press the new shortcut…";
    kbd.classList.add("recording");
    changeBtn.textContent = "Cancel";
    status.textContent = "Esc to cancel.";
    status.className = "small muted";
    window.addEventListener("keydown", onKey, true);
    window.addEventListener(LEAVE_EVENT, onLeave, { once: true });
  });
  resetBtn.addEventListener("click", () => apply(DEFAULT_SHORTCUT));

  showStatus();

  const waylandBox = h("div", { class: "note", hidden: true });
  void invoke<boolean>("is_wayland").then(async (wayland) => {
    if (!wayland) return;
    const command = await invoke<string>("quick_note_command");
    const code = h("code", { class: "command" }, command);
    waylandBox.hidden = false;
    waylandBox.append(
      h("p", {}, h("strong", {}, "You're on Wayland. "), "Global shortcuts set inside apps may not work here. Add the shortcut in your system's keyboard settings instead, with this command:"),
      h(
        "div",
        { class: "command-row" },
        code,
        h(
          "button",
          {
            class: "btn btn-small",
            onclick: async () => {
              try {
                await navigator.clipboard.writeText(command);
                toast("Command copied");
              } catch {
                getSelection()?.selectAllChildren(code);
              }
            },
          },
          "Copy",
        ),
      ),
      h(
        "ul",
        { class: "small steps" },
        h("li", {}, h("strong", {}, "GNOME: "), "Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts → +. Paste the command, then set the keys."),
        h("li", {}, h("strong", {}, "KDE Plasma: "), "System Settings → Shortcuts → Add New → Command or Script. Paste the command, then set the keys."),
      ),
      h("p", { class: "muted small" }, "Running that command opens quick capture in the Nook that's already running."),
    );
  });

  return section(
    "Quick capture",
    row("Shortcut", null, h("div", { class: "row-end" }, kbd, resetBtn, changeBtn)),
    status,
    waylandBox,
  );
}

// ---------- Daily reminder ----------

function reminderSection(): HTMLElement {
  const s = data.settings;
  const time = h("input", {
    type: "time",
    class: "input input-time",
    value: s.reminderTime,
    "aria-label": "Reminder time",
    disabled: !s.reminderOn,
  });
  time.addEventListener("change", () => {
    if (!time.value) return;
    s.reminderTime = time.value;
    save();
    scheduleReminder();
  });
  const test = h(
    "button",
    {
      class: "btn btn-small",
      hidden: !s.reminderOn,
      onclick: () => invoke("notify_reminder").catch((e) => toast(String(e), "error")),
    },
    "Send a test",
  );

  const toggle = switchRow("Daily reminder", "One notification: “Want to note where you stopped?”", s.reminderOn, (on) => {
    s.reminderOn = on;
    time.disabled = !on;
    test.hidden = !on;
    save();
    scheduleReminder();
  });

  return section(
    "Reminder",
    toggle.row,
    row("Time", null, h("div", { class: "row-end" }, test, time)),
    h(
      "p",
      { class: "muted small" },
      "It comes at most once a day, and only while Nook is running (in the tray counts). If your computer is off or asleep at that time, that day's reminder is skipped.",
    ),
  );
}

// ---------- Start at login ----------

function startupSection(): HTMLElement {
  const s = data.settings;
  const toggle = switchRow("Start at login", "Nook starts quietly in the tray when you log in.", s.startAtLogin, async (on) => {
    try {
      const actual = await invoke<boolean>("set_autostart", { enabled: on });
      s.startAtLogin = actual;
      save();
      return actual === on;
    } catch (e) {
      toast(String(e), "error");
      return false;
    }
  });
  // Show what the system really has (it can be changed outside Nook).
  void invoke<boolean>("get_autostart").then((actual) => {
    toggle.set(actual);
    if (actual !== s.startAtLogin) {
      s.startAtLogin = actual;
      save();
    }
  });
  return section("Startup", toggle.row);
}

// ---------- Data ----------

function dataSection(): HTMLElement {
  const where = h("code", { class: "command" }, "…");
  void dataFolder().then((p) => (where.textContent = p));
  const exported = h("p", { class: "small", hidden: true });

  const openData = h(
    "button",
    { class: "btn", onclick: () => invoke("open_folder", { which: "data" }).catch((e) => toast(String(e), "error")) },
    "Open data folder",
  );
  const exportBtn = h(
    "button",
    {
      class: "btn",
      onclick: async () => {
        try {
          await saved();
          const path = await invoke<string>("export_data", { today: localDate() });
          exported.hidden = false;
          exported.className = "small muted";
          exported.replaceChildren(
            "Saved a copy to ",
            h("code", {}, path),
            " ",
            h(
              "button",
              { class: "btn btn-small", onclick: () => invoke("open_folder", { which: "export" }).catch((e) => toast(String(e), "error")) },
              "Show",
            ),
          );
        } catch (e) {
          exported.hidden = false;
          exported.className = "small form-error";
          exported.textContent = String(e);
        }
      },
    },
    "Export data",
  );

  return section(
    "Your data",
    h("p", { class: "muted small" }, "Everything is in one file on this computer, with a daily backup kept for 7 days. Nothing is sent anywhere."),
    h("div", { class: "command-row" }, where),
    h("div", { class: "row-start" }, openData, exportBtn),
    exported,
  );
}

// ---------- About ----------

function keyTable(caption: string, keys: [string, string][]): HTMLElement {
  return h(
    "table",
    { class: "key-table" },
    h("caption", {}, caption),
    h("tbody", {}, keys.map(([k, what]) => h("tr", {}, h("th", { scope: "row" }, h("kbd", {}, k)), h("td", {}, what)))),
  );
}

function aboutSection(): HTMLElement {
  const version = h("span", {}, "");
  void getVersion().then((v) => (version.textContent = ` ${v}`));
  const el = section(
    "About",
    h("p", { class: "muted small" }, "Nook", version, ". Remember where you stopped. Everything works from the keyboard; letter keys work when you're not typing in a field."),
    keyTable(`Quick note (${effectiveShortcut(data.settings)})`, CAPTURE_KEYS),
    keyTable("Main window", MAIN_KEYS),
  );
  el.id = "about";
  el.tabIndex = -1;
  return el;
}
