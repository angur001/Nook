---
name: feature
description: Add or change a Nook feature or behaviour, from the user's request to a change tested in the app. Use whenever the user asks for new functionality, a UI change, or a change to how something works.
---

1. Read the spec that owns the area: `docs/SPEC.md`, or `docs/gamify-spec.md` for rewards (combo, confetti, dog, treats, sounds), or `docs/bookshelf-spec.md` for the Projects tab. Read the code it touches.
2. Ask about anything unclear before building: behaviour in both windows (main and quick note), the empty state, keyboard use, the dark theme. The owner wants questions, not guesses, and pushes back on over-engineering: propose the simplest version.
3. Write the change into that spec, consistent with the other two. Settings are listed twice: `SPEC.md` §5 and `gamify-spec.md` §6.
4. Show a short plan. For a visual change the owner usually wants a preview first: a standalone HTML demo in `docs/design/` (see the existing `*-preview.html`). Wait for a go-ahead. New pixel art: use the `pixel-art` skill.
5. Build it:
   - Pure logic in `src/model.ts` or `src/fx/rewards.ts`, with tests in the matching `*.test.ts`. UI-only code has no tests; a new stored field still gets a load-default test.
   - A new stored field or data format change: read `.claude/rules/tauri.md` first (backup, when to bump `SCHEMA_VERSION`).
   - Any UI change: read `.claude/rules/ui.md` first.
   - A new Rust command: register it in `lib.rs`'s `invoke_handler`; storage logic in `storage.rs` with a `#[test]`.
6. Run `npm test`, `npm run typecheck`, `npm run test:rust`.
7. Check it in the app with the `app-test` skill: screenshots in light and dark, and the quick note window if it's affected.
8. Report what changed and wait for the user to ask before committing.
