---
name: release
description: Cut a Nook release - bump version, tag, push, and watch the CI build until the draft release has its installers.
---

1. Run `npm test`, `npm run typecheck`, `npm run test:rust`. Stop if anything fails.
2. Set the same version `X.Y.Z` in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`; run `cargo check --manifest-path src-tauri/Cargo.toml` so Cargo.lock updates.
3. Commit (`git commit -F <msgfile>`), then `git tag -a vX.Y.Z -m "Nook vX.Y.Z"`; ask the user before pushing `main` and the tag.
4. Watch the build (no `gh` here; public API). Find the run, then poll its jobs:
   ```bash
   curl -s "https://api.github.com/repos/angur001/Nook/actions/runs?per_page=5" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s).workflow_runs.find(r=>r.head_branch==="vX.Y.Z");console.log(r?r.id+" "+r.status+" "+r.conclusion:"none")})'
   curl -s "https://api.github.com/repos/angur001/Nook/actions/runs/<id>/jobs" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const j of JSON.parse(s).jobs){console.log(j.name,j.status,j.conclusion);for(const st of j.steps)if(st.conclusion==="failure")console.log("  FAILED:",st.name)}})'
   ```
   A build takes about 10-15 min; poll with Monitor, not short sleeps.
5. When both jobs pass, "Attach to draft release" succeeded in each. Draft releases aren't visible without auth, so tell the user to open github.com/angur001/Nook/releases, check the .exe, .deb and .AppImage are there, and click Publish.
