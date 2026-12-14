---
name: app-test
description: Run Nook with sample data and drive it over CDP (eval JS, screenshots) without touching the user's real data. Use to check a change in the real app.
---

The user's real data is `%APPDATA%\dev.nook.desktop`. Helpers here: `cdp.cjs` (CommonJS, so `.cjs`: the package is `"type": "module"`) (`node cdp.cjs eval "<js>"` returns JSON; `node cdp.cjs shot <file.png>`), `sample.ts` (`node sample.ts <out.json>`: 6 projects, the first with a checkpoint, 10 Today tasks, 7 done).

1. Check nothing runs: `tasklist | grep -i nook`, `netstat -ano | grep ":1420 .*LISTEN"`. If something is running and I didn't start it, ask the user to close it. Never kill it.
2. Back up. Set the paths **once** and reuse the same variables for the restore (a mistyped restore path once deleted the data folder):
   ```bash
   B="<scratchpad>/.user-safe"; D="$APPDATA/dev.nook.desktop"
   rm -rf "$B" && cp -r "$D" "$B" && diff -r "$D" "$B" && echo BACKUP_OK
   node .claude/skills/app-test/sample.ts "$D/nook-data.json"
   ```
3. Start the app with Bash `run_in_background`:
   `export PATH="$USERPROFILE/.cargo/bin:$PATH" && WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333 npm run tauri dev > <scratchpad>/dev.log 2>&1`
   Wait for it with a single blocking Bash call: `until curl -s http://127.0.0.1:9333/json/version >/dev/null; do sleep 1; done; sleep 3`.
4. Drive it with `node .claude/skills/app-test/cdp.cjs eval "..."`, then use `shot` and Read the PNG.
   - Tabs: click the `.tab` whose text matches.
   - Try the other theme with `document.documentElement.dataset.theme='light'`. This isn't saved.
   - To call app modules, import them with the **same `?t=` URL the app uses** after a hot reload (look it up in `performance.getEntriesByType('resource')`). A plain import loads a second copy of the module.
5. Clean up:
   - Stop only my processes: nook.exe whose path is `...\Nook\src-tauri\target\debug\nook.exe`, and the owner of `Get-NetTCPConnection -LocalPort 1420 -State Listen`. Then TaskStop the background task.
   - Restore and verify: `rm -rf "$D" && cp -r "$B" "$D" && diff -r "$B" "$D" && echo RESTORED`.
