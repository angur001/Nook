---
name: release
description: Cut a Nook release - bump version, tag, push, and watch the CI build until the draft release has its installers, and draft the release notes. Use when the user asks for a release, a version bump, or release notes.
---

1. Release from `main`. Run `npm test`, `npm run typecheck` and `npm run test:rust`, and stop if anything fails.
2. Set the same version `X.Y.Z` in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`. A new feature bumps the minor number. Then run `cargo check --manifest-path src-tauri/Cargo.toml` so Cargo.lock updates.
3. Commit only those 4 files (`git commit -F <msgfile>`, message `Release vX.Y.Z`), then run `git tag -a vX.Y.Z -m "Nook vX.Y.Z"`. Ask the user before pushing `main` and the tag.
4. After the push, start a Monitor with the command `bash .claude/skills/release/watch.sh vX.Y.Z` and a 30 min timeout. It prints the jobs' state whenever it changes and ends at `ALL_DONE`. A build takes about 10-15 min.
5. While CI runs, draft release notes from `git log <previous tag>..vX.Y.Z` for the user to paste into the draft: short, user-facing, grouped by what changed in the app, no internal refactors.
6. Both jobs must pass, and "Attach to draft release" must show success in each. Draft releases aren't visible without signing in, so tell the user to open github.com/angur001/Nook/releases, check that the .exe and .deb are there, paste the notes, and click Publish.
