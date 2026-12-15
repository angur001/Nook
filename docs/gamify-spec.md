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
| `basket.ts` | Treat basket, treat drop and dragging treats to the dog (pixel art) |
| `dog.ts` | Pixel dog: sleep, wake on click, head tilt, yawn. `mountDog` returns `{ element, busy, mouth, eat, pose, z, tilt, yawn, pet }` (pet: the easter egg's hop, SPEC.md) |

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
- It gets a deeper sound, a larger burst and a golden treat.
- Unticking is always a single click.

## 4. Treats
Owner request, December 2026. This replaced Today's jar.

**The basket**
- Shown on the Today view only, fixed to the window's bottom-left corner (opposite the dog). It stays put while the page scrolls. An empty basket looks empty and clicks pass through it.
- Every completed task (any project) drops a biscuit into it; a big task drops a golden treat instead.
- Treats stay until the dog eats them, also overnight and after a restart. They are saved in the data file (`treats`, and `fedOn` on the task: additive fields, no schema bump). Deleting the task or **Clear completed** keeps its treat.
- A task gives at most one treat a day. Unticking takes back an uneaten treat and re-ticking returns it; once eaten, re-ticking gives none that day.
- 11 treats are drawn, then "+n". Golden ones lie on top and are never hidden before biscuits.
- Every time the Today list is cleared (the last open task completed, not an untick + re-tick): the basket wobbles and the rising melody plays.

**Feeding**
- Press on the basket and drag: the nearest treat follows the pointer. Over the dog, the dog wakes and opens its mouth; if the treat leaves, it closes its mouth and goes back to sleep.
- Dropped on the dog: it chews, licks its lips and smiles, and one heart rises. A golden treat gives five hearts and three hops.
- Dropped anywhere else, `Esc`, or leaving the window or the page: the treat glides back to the basket.
- Keyboard: `Enter` or `Space` on the basket feeds one treat, biscuits before golden ones.
- With the dog hidden, treats keep collecting; feeding by keyboard says the dog is hidden.

**Sounds:** a soft tap when a treat lands (plus a chime if golden), a light tick when picked up, three crunches and two happy notes when eaten. A golden treat has brighter crunches and a rising sparkle.

## 5. No farming
- A task earns its sound and surprise roll once per day. Unticking and ticking again returns an uneaten treat with no sound or surprise. Save this with the task, so a restart does not reset it (`rewards.ts` only remembers it while running).

## 6. Settings
- Sound on/off and volume (`soundSettings`), animations on/off, dog surprises on/off, show dog on/off.
- With animations off or "reduce motion" on: no bursts, drops, wobble or dog tricks. Ticking still works, including hold.

## Not included
Collectibles, growing den, streaks, points, statistics, notifications for rewards, sharing between users.

## Done when
- [ ] Three quick completions play three rising notes.
- [ ] A big task cannot be completed by a single click, and can be completed by keyboard.
- [ ] The basket holds the same treats after a restart, and a task never gives two treats in one day.
- [ ] A treat dropped on the dog is eaten; dropped anywhere else, it goes back to the basket.
- [ ] Re-ticking a task plays no sound and triggers no surprise.
- [ ] Tests cover combo timing, surprise cooldown and the treat rules.
- [ ] Sounds work in the Linux package.
