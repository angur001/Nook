# Nook

Small offline desktop app (Tauri 2 + plain TypeScript/HTML/CSS, Vite for building only). Projects with checkpoints ("where I was / next step"), tasks, a Today list, and a quick-capture window on a global shortcut (default Ctrl+Alt+N). Users: owner on Windows, partner on Linux (Wayland possible). UI in English. SPEC.md is the source of truth; `gamify-spec.md` adds the rewards update and wins on rewards.

## Rules
- Only official Tauri plugins already used: global-shortcut, single-instance, notification, autostart. Ask before adding any dependency (npm or cargo).
- No feature that isn't in SPEC.md. No network, telemetry, or accounts.
- Edit files with Edit/Write or node, never PowerShell Get-Content/Set-Content (corrupts UTF-8).
- Commit messages: write to a file and use `git commit -F` (PowerShell splits quoted messages).

## Commands
- `npm run tauri dev`: run the app with hot reload. If `cargo` isn't found, the terminal predates the Rust install: open a new one.
- `npm test` (node:test, `src/**/*.test.ts`), `npm run typecheck`, `npm run test:rust`: run all three before committing.
- `npx tauri build --bundles nsis`: Windows installer in `src-tauri/target/release/bundle/nsis/`. Quit the running Nook first (nook.exe gets locked).
- No `gh` CLI. Read CI status with curl on the public API: `https://api.github.com/repos/angur001/Nook/actions/runs`.

## Architecture
- `src-tauri/src/lib.rs`: commands, tray (Open / Quick note / Quit), plugins (single_instance first), launch flags `--quick-note` and `--hidden` (autostart). Windows have `create:false` in tauri.conf.json and are built in `setup` after `app.manage(...)`; otherwise commands run before the state exists in release builds. Closing a window hides it. `window_ready` shows a window after its first render.
- `src-tauri/src/storage.rs`: the JSON file in the app data dir (`dev.nook.desktop`). Atomic write (tmp + fsync + rename), daily backups `nook-data-YYYY-MM-DD.json` (keeps 7; the date comes from JS local time), `schemaVersion` 2 (`parseData` migrates 1 → 2; bump both `SCHEMA_VERSION`s together). If loading fails, saving is blocked until the user restores a backup; the bad file is kept as `nook-data.unreadable-<secs>.json`. Has Rust unit tests.
- The main window is the **only writer** of the data file. The capture window (`capture.html`, `src/capture.ts`) talks to it through events in `src/bridge.ts` (`nook://projects`, `capture-ready`, `capture-add`, `capture-complete`, `capture-result`, `capture-shown`, `quit`). The projects payload also carries the open tasks, which capture lists and ticks (main runs `completeWithRewards`, capture plays the pop); capture resizes its window to fit (`core:window:allow-set-size`).
- Keyboard: `src/keys.ts` holds the main-window shortcuts and both lists shown in Settings → About; letter keys skip text fields and open dialogs. Refocus after a redraw with `focusQuiet` (tasks.ts), never plain `focus()`, or the page jumps.
- Loose tasks: `Task.projectId === null`, always `today: true`, shown only in Today (first), deleted rather than removed; finished ones are pruned on load after their day. Capture offers them as the "No project · Today" option (value `""`) in task mode.
- Theme: `settings.theme` (system/light/dark). `src/theme.ts` sets `<html data-theme>` and the native window theme; "system" uses Tauri's window theme, not prefers-color-scheme. Colours are CSS variables in `:root` with `:root[data-theme="dark"]` overrides: never hard-code a colour; keep both themes at WCAG AA.
- `src/model.ts`: pure data logic (types, mutations, dates, reminder timing, `shortcutFromKey`), tested in `model.test.ts`. Put new logic here, with a test.
- `src/store.ts`: data in memory, load, serialized save, sends the project list to capture. `src/main.ts`: startup, routing, capture handling, shortcut, reminder. `src/router.ts` + `src/views/*`: screens (home, today, project, tasks, settings, archive, nav).
- `src/sound.ts` (Web Audio, synthesized), `src/effects.ts` (WAAPI; respects the `no-motion` class from settings and prefers-reduced-motion), `src/dom.ts` (`h()` helper, dialogs, toast).
- `src/fx/`: everything rewards. `sounds.ts` (all Web Audio sounds, context suspended 4 s after the last one), `effects.ts` (confetti, row slide, banners), `rewards.ts` (combo + surprise rules, pure, tested), `check.ts` (checkbox with hold-to-complete for big tasks), `jar.ts` (Today's jar), `dog.ts` (user-supplied art + CSS tricks; keep it as supplied), `dog-host.ts` (mounts the dog in `<footer id="dog">`, `tabIndex -1`; plays the sleeping loop from a 4 fps timer instead of dog.ts's infinite CSS loops, which cost 18-38% CPU without the GPU; pauses when unfocused / 20 s idle; `dogSurprise`). Demos and reference art (not app code) live in `design/`.
- styles.css turns off dog.ts's idle CSS loops with `:not(.awake, .spin, .leaf)`: keep the trick classes excluded, or the leaf (which ends on its head animation) leaves the dog stuck.
- Rewards: `completeTask` returns `rewarded` (first completion of the task that day, stored as `task.rewardedOn`); only rewarded completions go to `rewards.taskDone` (combo step, surprise roll). The jar is rebuilt from `jarPebbles(data)` (tasks done today, plus `data.clearedPebbles` left by Today's "Clear completed").
- Shortcut recording uses `keyCode` (works on AZERTY), falling back to `code`.
- Both windows must have identical `additionalBrowserArgs` (includes `--disable-gpu`; halves memory on Windows).

## Release
Use the `release` skill. Pushing a `v*` tag makes `.github/workflows/build.yml` build the NSIS installer (Windows) and the .deb (Ubuntu 22.04; no AppImage any more) and attach them to a **draft** release. The owner publishes it by hand.
