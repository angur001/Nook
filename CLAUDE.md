# Nook

Offline Tauri 2 desktop app, plain TS/HTML/CSS (Vite builds only). Users: the owner on Windows, his partner on Linux (Wayland possible). `docs/SPEC.md` is the source of truth; `docs/gamify-spec.md` wins on rewards, `docs/bookshelf-spec.md` on the Projects tab. A feature the user asks for goes into the spec that owns its area. Design previews (demos, not app code) are in `docs/design/`.

## Map
- `src/main.ts` main window; `src/capture.ts` quick note window (`capture.html`). Views in `src/views/`, rewards, dog and effects in `src/fx/`.
- `src/model.ts` pure logic and data format; `src/store.ts` loads/saves through Tauri commands.
- `src-tauri/src/lib.rs` windows, tray, shortcut, commands; `storage.rs` the data file and its backups.
- The main window is the only writer of the data file; the capture window talks to it through `src/bridge.ts` events.
- Settings: `Settings`/`DEFAULT_SETTINGS` in `model.ts`, UI in `views/settings.ts` (`save()` also sends them to the quick note). Effects read a separate `FxSettings` (`fx/sounds.ts`), built in `store.ts` `fxFromSettings`, sent over the bridge, with a hard-coded start value in `capture.ts`: a new effect setting touches all three.
- A completed task's rewards (sounds, confetti, treats) play from `fx/effects.ts` `taskCompleted`, called by both windows.
- Area rules load from `.claude/rules/` (UI, Tauri/storage). Workflows: skills `feature`, `app-test`, `pixel-art`, `release`.

## Rules
- Ask before adding any dependency (npm or cargo).
- No feature that isn't in the specs (`docs/`). No network, telemetry or accounts.
- Edit files with Edit/Write or node, never PowerShell Get-Content/Set-Content (corrupts UTF-8).
- Commit with `git commit -F <file>` (PowerShell splits quoted messages). Commit/push only when asked. Work on `main` unless the user asks for a branch.
- Pure logic goes in `src/model.ts` (or `src/fx/rewards.ts`) with a test.

## Commands
- `npm test`, `npm run typecheck`, `npm run test:rust`; `npm run build` for the front-end bundle.
- `npm run tauri dev`. If `cargo` isn't found: `export PATH="$USERPROFILE/.cargo/bin:$PATH"`.
- No `gh` CLI: read CI with curl on `https://api.github.com/repos/angur001/Nook/actions/runs`. Releases: use the `release` skill (CI builds the .exe and .deb into a **draft** release; the owner publishes it).
- `tsconfig.json` excludes `*.test.ts`, so typecheck doesn't cover tests.

## Testing in the app
Use the `app-test` skill. It runs the app with sample data, drives it over CDP, then restores the user's real data from `%APPDATA%\dev.nook.desktop`. Never kill a Nook or Vite process I didn't start.

## Done means
The three checks pass, the specs describe the change, UI changes were seen in the app in both themes, and nothing is committed until the user says so.

## Keeping these files current
Update CLAUDE.md, `.claude/rules/` and `.claude/skills/` when a convention or command changes, or when the user corrects the same mistake twice. Each fact lives in one place.
