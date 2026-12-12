# Nook

Small offline desktop app (Tauri 2 + plain TypeScript/HTML/CSS, Vite for building only). Projects with checkpoints ("where I was / next step"), tasks, a Today list, and a quick-capture window on a global shortcut (default Ctrl+Alt+N). Users: owner on Windows, partner on Linux (Wayland possible). UI in English. SPEC.md is the source of truth (its Ctrl+Alt+Space default is outdated).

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
- `src-tauri/src/storage.rs`: the JSON file in the app data dir (`dev.nook.desktop`). Atomic write (tmp + fsync + rename), daily backups `nook-data-YYYY-MM-DD.json` (keeps 7; the date comes from JS local time), `schemaVersion` 1. If loading fails, saving is blocked until the user restores a backup; the bad file is kept as `nook-data.unreadable-<secs>.json`. Has Rust unit tests.
- The main window is the **only writer** of the data file. The capture window (`capture.html`, `src/capture.ts`) talks to it through events in `src/bridge.ts` (`nook://projects`, `capture-ready`, `capture-add`, `capture-result`, `capture-shown`, `quit`).
- `src/model.ts`: pure data logic (types, mutations, dates, reminder timing, `shortcutFromKey`), tested in `model.test.ts`. Put new logic here, with a test.
- `src/store.ts`: data in memory, load, serialized save, sends the project list to capture. `src/main.ts`: startup, routing, capture handling, shortcut, reminder. `src/router.ts` + `src/views/*`: screens (home, today, project, tasks, settings, archive, nav).
- `src/sound.ts` (Web Audio, synthesized), `src/effects.ts` (WAAPI; respects the `no-motion` class from settings and prefers-reduced-motion), `src/dom.ts` (`h()` helper, dialogs, toast).
- Shortcut recording uses `keyCode` (works on AZERTY), falling back to `code`.
- Both windows must have identical `additionalBrowserArgs` (includes `--disable-gpu`; halves memory on Windows).

## Release
Use the `release` skill. Pushing a `v*` tag makes `.github/workflows/build.yml` build the NSIS installer (Windows) and the deb + AppImage (Ubuntu 22.04) and attach them to a **draft** release. The owner publishes it by hand.
