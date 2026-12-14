# Nook: rewards update (gamify spec)

Read `SPEC.md` first. This adds to it. Where the two differ on rewards, this file wins.

## Goal
Make real progress feel satisfying. Rewards follow work (finishing tasks, saving checkpoints), never just opening or clicking around the app.

## Assets provided
These now live in `src/fx/`.

| File | Contains |
|---|---|
| `sounds.ts` | All sounds, synthesised (no audio files) |
| `rewards.ts` | Combo and surprise rules |
| `check.ts` | Checkbox with particle burst and hold-to-complete |
| `jar.ts` | Today's jar and pebble drop (pixel art) |
| `dog.ts` | Pixel dog: sleep, wake on click, head tilt, yawn. `mountDog` returns `{ element, busy, pose, z, tilt, yawn, pet }` (pet: the easter egg's hop, SPEC.md) |

`design/rewards-preview.html` shows them working together; it is a demo, not app code. Adapt colours to the app theme, keep the behaviour.

## 1. Combo sounds
- Each task finished within 30 seconds of the previous one plays one step higher, up to 8 steps.
- After a longer gap it starts again at the bottom. No counter is shown, so there is nothing to lose.
- The confetti grows with the combo too (owner request, December 2026): each step throws more pieces a little further (step 6 about 2.8x step 0). The top step (8th) throws pixel gold stars (`assets/pixel/star.png`, at 1x or 2x) instead of confetti. The rule is `comboBurst` in `rewards.ts`. A re-tick gets the step-0 burst.

## 2. Dog surprises
- On a task completion: 12% chance of a head tilt or a yawn, with a short twinkle. (These replaced the spin and the leaf with the pixel dog: they face the viewer, so they need few frames.)
- At least 3 completions between two surprises.
- Never while the quick capture window is in use.

## 3. Big tasks and hold-to-complete
- A task can be marked "big" with a small toggle. It is stored as `big: boolean` on the task (default false; added in schema version 2).
- A big task is completed by holding the checkbox for 0.6 s (mouse, Space or Enter). Releasing early cancels.
- It gets a deeper sound, a larger burst and a larger pebble.
- Unticking is always a single click.

## 4. Today's jar
- Shown on the Today view, fixed to the window's bottom-left corner (opposite the dog), like the dog: it stays put while the page scrolls and clicks pass through it.
- One pebble per task completed today. It empties at local midnight, also if the app stays open.
- Build it from saved data (today's completed tasks, plus the pebbles kept by **Clear completed**, see SPEC 4.4), so it survives a restart. Unticking removes the pebble.
- After 40 pebbles it shows "+n".
- Every time the Today list is cleared (the last open task completed, not an untick + re-tick): the jar wobbles and the rising melody plays.

## 5. No farming
- A task earns its sound and surprise roll once per day. Unticking and ticking again restores the pebble with no sound or surprise. Save this with the task, so a restart does not reset it (`rewards.ts` only remembers it while running).

## 6. Settings
- Sound on/off and volume (`soundSettings`), animations on/off, dog surprises on/off, show dog on/off.
- With animations off or "reduce motion" on: no bursts, drops, wobble or dog tricks. Ticking still works, including hold.

## Not included
Treats, collectibles, growing den, streaks, points, statistics, notifications for rewards, sharing between users.

## Done when
- [ ] Three quick completions play three rising notes.
- [ ] A big task cannot be completed by a single click, and can be completed by keyboard.
- [ ] The jar matches the number of tasks completed today, after a restart too.
- [ ] Re-ticking a task plays no sound and triggers no surprise.
- [ ] Tests cover combo timing, surprise cooldown and the midnight reset.
- [ ] Sounds work in the Linux package.
