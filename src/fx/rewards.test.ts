import { test } from "node:test";
import assert from "node:assert/strict";
import { COMBO_STEPS, COMBO_WINDOW_MS, comboBurst, createPetCounter, createRewards, pickNote, PET_WINDOW_MS, SURPRISE_COOLDOWN, WALAE_NOTES } from "./rewards.ts";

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

test("easter egg: five clicks within two seconds, then it starts over", () => {
  const p = createPetCounter();
  const hits = [0, 300, 600, 900, 1200, 1500].map((t) => p.click(t));
  assert.deepEqual(hits, [false, false, false, false, true, false]);
  const slow = createPetCounter();
  assert.deepEqual([0, 600, 1200, 1800, 2400].map((t) => slow.click(t)), [false, false, false, false, false], "the first click is too old by the fifth");
  assert.equal(slow.click(2400 + PET_WINDOW_MS - 1), false);
});

test("easter egg: a note is never the same twice in a row, and every note can come", () => {
  const n = WALAE_NOTES.length;
  const seen = new Set<number>();
  for (let last = 0; last < n; last++)
    for (let k = 0; k < n - 1; k++) {
      const i = pickNote(last, () => k / (n - 1));
      assert.notEqual(i, last);
      assert.ok(i >= 0 && i < n);
      seen.add(i);
    }
  assert.equal(seen.size, n);
  assert.equal(pickNote(null, () => 0.999), n - 1);
});

test("combo burst: more confetti at each step, stars only at the top step", () => {
  for (const big of [false, true]) {
    for (let s = 1; s < COMBO_STEPS - 1; s++) {
      const a = comboBurst(s - 1, big);
      const b = comboBurst(s, big);
      assert.ok(b.count[0] >= a.count[0] && b.count[1] > a.count[1], `step ${s} throws more (big: ${big})`);
      assert.equal(b.stars, false);
    }
    assert.equal(comboBurst(COMBO_STEPS - 1, big).stars, true);
    assert.deepEqual(comboBurst(99, big), comboBurst(COMBO_STEPS - 1, big), "steps past the top stay at the top");
  }
  assert.deepEqual(comboBurst(0, false).count, [6, 10], "step 0 keeps the original few pieces");
  assert.ok(comboBurst(0, true).count[0] > comboBurst(0, false).count[1], "a big task still throws more");
});
