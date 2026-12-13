import { test } from "node:test";
import assert from "node:assert/strict";
import { COMBO_WINDOW_MS, createRewards, SURPRISE_COOLDOWN } from "./rewards.ts";

const MIN = 60_000;

test("combo: each completion within 30 seconds plays one step higher, up to 8 steps", () => {
  const r = createRewards(() => 1); // never a surprise
  let now = 0;
  const steps = [];
  for (let i = 0; i < 10; i++) {
    steps.push(r.taskDone(now).step);
    now += 10_000;
  }
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7]);
});

test("combo: a longer gap starts again at the bottom; exactly 30 seconds still counts", () => {
  const r = createRewards(() => 1);
  assert.equal(r.taskDone(0).step, 0);
  assert.equal(r.taskDone(COMBO_WINDOW_MS).step, 1, "30 seconds later");
  assert.equal(r.taskDone(2 * COMBO_WINDOW_MS + 1).step, 0, "just over 30 seconds later");
});

test("surprises: about 12%, and at least 3 completions between two surprises", () => {
  // A random source that would always allow a surprise: the cooldown alone decides.
  const always = createRewards(() => 0);
  const got = Array.from({ length: 12 }, (_, i) => always.taskDone(i * MIN).surprise !== null);
  assert.deepEqual(got, [true, false, false, false, true, false, false, false, true, false, false, false]);
  assert.equal(SURPRISE_COOLDOWN, 3);

  // The random source is only asked once the cooldown has passed: first the chance (0.11 is
  // under 12%, 0.13 over it), then a head tilt (< 0.5) or a yawn.
  const kinds: string[] = [];
  const seq = [0.11, 0.2, 0.13, 0.11, 0.7];
  const r = createRewards(() => seq.shift() ?? 1);
  for (let i = 0; i < 6; i++) kinds.push(String(r.taskDone(i * MIN).surprise));
  assert.deepEqual(kinds, ["tilt", "null", "null", "null", "null", "yawn"]);
  assert.equal(seq.length, 0, "no extra random calls during the cooldown");
});
