// Combo and surprise rules. No DOM, so it is easy to test.
// Only rewarded completions are passed in: whether a task already earned its reward today is
// saved with the task (model.completeTask), so re-ticking never reaches this module.
export const COMBO_WINDOW_MS = 10 * 60 * 1000;
export const COMBO_STEPS = 8;
export const SURPRISE_CHANCE = 0.12;
/** At least this many completions between two surprises. */
export const SURPRISE_COOLDOWN = 3;

export type Surprise = "spin" | "leaf";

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
        surprise = random() < 0.5 ? "spin" : "leaf";
        sinceSurprise = 0;
      }
      return { step, surprise };
    },
  };
}
