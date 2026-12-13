# Nook

Offline Tauri 2 desktop app, plain TS/HTML/CSS (Vite builds only). Users: the owner on Windows, his partner on Linux (Wayland possible). `docs/SPEC.md` is the source of truth; `docs/gamify-spec.md` wins on rewards, `docs/bookshelf-spec.md` on the Projects tab. Features the user asks for go into SPEC.md too. Design previews (demos, not app code) are in `docs/design/`.

## Rules
- Ask before adding any dependency (npm or cargo). Tauri plugins: only global-shortcut, single-instance, notification, autostart.
- No feature that isn't in the specs (`docs/`). No network, telemetry or accounts.
- Edit files with Edit/Write or node, never PowerShell Get-Content/Set-Content (corrupts UTF-8).
- Commit with `git commit -F <file>` (PowerShell splits quoted messages). Commit/push only when asked.
- Colours are CSS variables with `:root[data-theme="dark"]` overrides: never hard-code one; keep both themes at WCAG AA.
- Pure logic goes in `src/model.ts` (or `src/fx/rewards.ts`) with a test.

## Commands
- `npm test`, `npm run typecheck`, `npm run test:rust`: run all three before committing.
- `npm run tauri dev`. If `cargo` isn't found: `export PATH="$USERPROFILE/.cargo/bin:$PATH"`.
- No `gh` CLI: read CI with curl on `https://api.github.com/repos/angur001/Nook/actions/runs`. Releases: use the `release` skill (CI builds the .exe and .deb into a **draft** release; the owner publishes it).

## Testing in the app (the user's real data lives in `%APPDATA%\dev.nook.desktop`)
1. Check no Nook / Vite (port 1420) is running; if one is and I didn't start it, ask the user to close it. Never kill it.
2. Copy the data folder to the scratchpad, rename it to `.user-safe`, write sample data, run `npm run tauri dev` with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` and drive it over CDP.
3. Afterwards stop only the PIDs I started (nook.exe and Vite's listener on 1420), restore the folder and `cmp` it against the copy.
Back up the data file before changing its format; bump `SCHEMA_VERSION` in model.ts and storage.rs together.

## Non-obvious constraints
- Windows are `create:false` in tauri.conf.json and built in `setup` after `app.manage(...)`, or commands run before the state exists in release builds.
- The main window is the only writer of the data file; the capture window talks to it through `src/bridge.ts` events.
- Both windows need identical `additionalBrowserArgs` (`--disable-gpu` halves memory). Without the GPU, CSS animation is expensive (an infinite loop cost 18-38% CPU): the dog's sleeping loop runs on a 4 fps timer (`dog-host.ts`) and its moves are timer-stepped canvas frames (`dog.ts`). No infinite CSS loops.
- Pixel art comes from PixelLab; log every generation in `docs/design/pixel/manifest.md` (raw outputs in `raw/`). App copies live in `src/assets/pixel/`: `dog.png` is one 80x64 sheet (frame order in dog.ts), spine-tint/spine-keep must stay in step with the `STYLES` table in `fx/spine.ts`. Draw sprites at whole-number scale with smoothing off.
- Theme "system" follows Tauri's window theme, not prefers-color-scheme (unreliable on WebKitGTK).
- Shortcut recording uses `keyCode` (AZERTY), falling back to `code`.
- Refocus after a redraw with `focusQuiet` (views/tasks.ts), never plain `focus()`, or the page jumps.
