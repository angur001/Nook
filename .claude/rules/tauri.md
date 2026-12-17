---
paths:
  - "src-tauri/**"
  - "src/model.ts"
  - "src/store.ts"
  - "src/bridge.ts"
---

# Tauri and the data file

- Tauri plugins: only global-shortcut, single-instance, notification, autostart.
- Windows are `create:false` in tauri.conf.json and built in `setup` after `app.manage(...)`, or commands run before the state exists in release builds.
- Both windows need identical `additionalBrowserArgs` (`--disable-gpu` halves memory).
- A new window permission goes in `src-tauri/capabilities/default.json`.
- Before any data format change, back up `%APPDATA%\dev.nook.desktop`.
- Adding a field: no version bump. Give it a default in `parseData` (`model.ts`); new settings get it for free from the `DEFAULT_SETTINGS` merge. Add a test that a file without the field loads (like the `shelfProjectId` one).
- Bump `SCHEMA_VERSION` in `model.ts` and `storage.rs` together (a test checks they match) only when a field is renamed, removed or changes meaning, and migrate in `parseData`. A bump makes older Nook builds refuse the file.
