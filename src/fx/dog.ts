// Nook dog: a pixel golden retriever (art: docs/design/pixel/manifest.md). It sleeps, wakes on a
// click, and has two surprises (tilt, yawn) and a happy hop for the easter egg (pet). Every frame is drawn on a canvas from one sprite
// sheet and stepped by timers: no CSS animation, so it stays cheap without the GPU.
// dog-host.ts plays the sleeping loop through pose().

const SHEET = new URL("../assets/pixel/dog.png", import.meta.url).href;
/** One frame of the sheet, in art pixels; shown at 2x. */
const W = 80;
const H = 64;

/** Sheet cells: 0 asleep, 1-8 waking (4 a glance, 7 awake, 8 drowsy), 9-12 head tilt, 13-18 yawn. */
const ASLEEP = 0;
/** dy: whole art pixels up (negative) for a hop. */
type Step = [frame: number, ms: number, dy?: number];
const MOVES = {
  // About 3 s, like the earlier wake-up: eyes open, head up, a glance, a drowsy blink, back to sleep.
  awake: [[1, 150], [2, 150], [3, 150], [4, 450], [3, 200], [5, 200], [6, 150], [7, 450], [8, 120], [7, 500], [8, 300], [1, 250]],
  // Wakes, winks, tilts its head with an ear up, holds it, and goes back to sleep.
  tilt: [[2, 120], [3, 120], [6, 120], [7, 250], [9, 150], [10, 200], [9, 120], [11, 150], [12, 900], [11, 150], [7, 400], [8, 200], [1, 200]],
  // Yawns without waking: mouth wide, a smile, settles.
  yawn: [[13, 200], [14, 180], [15, 700], [16, 300], [17, 200], [18, 200]],
  // Easter egg: wide awake, two little hops, a big smile, back to sleep.
  pet: [[7, 120], [7, 70, -2], [7, 110, -3], [7, 70, -2], [7, 110], [7, 70, -2], [7, 110, -3], [7, 70, -2], [7, 250], [16, 900], [17, 200], [18, 250], [8, 300], [1, 250]],
} satisfies Record<string, Step[]>;
export type Move = keyof typeof MOVES;

/** The back lowers by one art pixel on the out-breath: rows above this one move down. */
const BREATH_ROW = 34;

export function mountDog(parent: HTMLElement, animationsOn: () => boolean = () => true) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "nook-dog-button";
  button.setAttribute("aria-label", "Wake the dog");
  const canvas = document.createElement("canvas");
  canvas.className = "nook-dog sprite sprite-rim";
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Sleeping dog");
  const z1 = document.createElement("span");
  const z2 = document.createElement("span");
  z1.className = "z";
  z2.className = "z z2";
  z1.textContent = z2.textContent = "z";
  button.append(canvas, z1, z2);
  parent.append(button);

  const ctx = canvas.getContext("2d")!;
  const sheet = new Image();
  let ready = false;
  let breath = 0;
  let playing: Move | null = null;
  let stepTimer: ReturnType<typeof setTimeout> | undefined;

  const draw = (frame: number, dy = 0) => {
    if (!ready) return;
    ctx.clearRect(0, 0, W, H);
    if (dy) return ctx.drawImage(sheet, frame * W, 0, W, H, 0, dy, W, H);
    if (frame === ASLEEP && breath) {
      ctx.drawImage(sheet, 0, BREATH_ROW, W, H - BREATH_ROW, 0, BREATH_ROW, W, H - BREATH_ROW);
      ctx.drawImage(sheet, 0, 0, W, BREATH_ROW, 0, 1, W, BREATH_ROW);
    } else {
      ctx.drawImage(sheet, frame * W, 0, W, H, 0, 0, W, H);
    }
  };
  sheet.onload = () => {
    ready = true;
    draw(ASLEEP);
  };
  sheet.src = SHEET;

  /**
   * Plays a move unless one is running (`interrupt` stops it instead), animations are off or the
   * system asks for less motion.
   */
  const play = (name: Move, interrupt = false): boolean => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if ((playing && !interrupt) || !animationsOn() || still || !ready) return false;
    clearTimeout(stepTimer);
    playing = name;
    button.classList.add("busy");
    const steps = MOVES[name];
    let i = 0;
    const next = () => {
      if (i === steps.length) {
        playing = null;
        button.classList.remove("busy");
        draw(ASLEEP);
        return;
      }
      const [frame, ms, dy] = steps[i++];
      draw(frame, dy);
      stepTimer = setTimeout(next, ms);
    };
    next();
    return true;
  };
  button.addEventListener("click", () => play("awake"));

  return {
    element: button,
    /** Whether a move owns the canvas (the sleeping loop then leaves it alone). */
    busy: () => playing !== null,
    /** Sleeping pose for the loop: 0 breathing in, 1 breathing out. */
    pose(out: 0 | 1) {
      if (playing || breath === out) return;
      breath = out;
      draw(ASLEEP);
    },
    z: [z1, z2] as const,
    tilt: () => play("tilt"),
    yawn: () => play("yawn"),
    /** The easter egg's hop: cuts short the wake-up the first clicks started. */
    pet: () => play("pet", true),
  };
}
