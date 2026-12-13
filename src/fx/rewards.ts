// Combo and surprise rules. No DOM, so it is easy to test.
// Only rewarded completions are passed in: whether a task already earned its reward today is
// saved with the task (model.completeTask), so re-ticking never reaches this module.
export const COMBO_WINDOW_MS = 30 * 1000;
export const COMBO_STEPS = 8;
export const SURPRISE_CHANCE = 0.12;
/** At least this many completions between two surprises. */
export const SURPRISE_COOLDOWN = 3;

export type Surprise = "tilt" | "yawn";

export function createRewards(random: () => number = Math.random) {
  let step = 0;
  let lastDone = -Infinity;
  // Kept in memory only: a restart allows a surprise a little sooner, which is harmless.
  let sinceSurprise = SURPRISE_COOLDOWN;

  return {
    /** A task earned its reward: returns its combo step (0..7) and maybe a dog surprise. */
    taskDone(now = Date.now()): { step: number; surprise: Surprise | null } {
      step = now - lastDone <= COMBO_WINDOW_MS ? Math.min(step + 1, COMBO_STEPS - 1) : 0;
      lastDone = now;
      sinceSurprise += 1;
      let surprise: Surprise | null = null;
      if (sinceSurprise > SURPRISE_COOLDOWN && random() < SURPRISE_CHANCE) {
        surprise = random() < 0.5 ? "tilt" : "yawn";
        sinceSurprise = 0;
      }
      return { step, surprise };
    },
  };
}

// ---------- Easter egg for Walae (SPEC.md, "The dog") ----------

/** Notes the dog shows after a quick run of pets. Written by the owner for Walae. */
export const WALAE_NOTES = [
  "Proud of you poopiesh",
  "You are doing great today babish",
  "Keep going babish you're the best",
  "You can do anything you want babish",
  "Love you Waloua, keep going",
  "Best Waloua Everrr",
  "Zgay ela lkliyeb mskin :(",
  "I'm always with you poopiesh",
];
export const PET_CLICKS = 5;
export const PET_WINDOW_MS = 2000;

/** Counts clicks on the dog: true on the PET_CLICKS-th click within PET_WINDOW_MS, then starts over. */
export function createPetCounter() {
  let clicks: number[] = [];
  return {
    click(now = Date.now()): boolean {
      clicks = [...clicks.filter((t) => now - t < PET_WINDOW_MS), now];
      if (clicks.length < PET_CLICKS) return false;
      clicks = [];
      return true;
    },
  };
}

/** A note index other than the last one shown, so the same note never comes twice in a row. */
export function pickNote(last: number | null, random: () => number = Math.random, count = WALAE_NOTES.length): number {
  if (count < 2 || last === null || last < 0 || last >= count) return Math.floor(random() * count);
  const i = Math.floor(random() * (count - 1));
  return i >= last ? i + 1 : i;
}
