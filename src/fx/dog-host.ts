// Hosts the pixel dog (dog.ts) in the main window: mounting, the sleeping loop, surprises, treats and
// the easter egg for Walae (a quick run of pets: a hop, a rising heart and a note).
//
// The sleeping loop (breathing, drifting z's) runs on a slow timer: a frame every 250 ms costs about
// 1.5% of a core without the GPU, where an endless CSS loop cost 18-38%. Moves (wake-up, tilt, yawn)
// are stepped by dog.ts itself. The loop only runs while someone is around.
import { Window } from "@tauri-apps/api/window";
import { mountDog } from "./dog.ts";
import { sounds } from "./sounds.ts";
import { createPetCounter, pickNote, WALAE_NOTES, type Surprise } from "./rewards.ts";

const FPS = 4;
const IDLE_MS = 20_000;
const CYCLE_MS = 3500;
const Z2_DELAY_MS = 1200;

/** 0 → 1 → 0 over one cycle, eased like ease-in-out. */
const wave = (t: number) => (1 - Math.cos(2 * Math.PI * t)) / 2;
const phase = (ms: number) => (((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS) / CYCLE_MS;

type Dog = ReturnType<typeof mountDog>;

function sleepingLoop(d: Dog) {
  let timer: ReturnType<typeof setInterval> | undefined;
  const start = performance.now();

  const tick = () => {
    if (d.busy()) return; // a move owns the canvas; the z's hide while it runs (styles.css)
    const now = performance.now() - start;
    // Breathing out for the middle of each cycle: two whole-pixel poses, nothing in between.
    d.pose(wave(phase(now)) > 0.5 ? 1 : 0);
    for (const [z, delay] of [[d.z[0], 0], [d.z[1], Z2_DELAY_MS]] as const) {
      const t = phase(now - delay);
      z.style.opacity = (t < 0.4 ? t / 0.4 : (1 - t) / 0.6).toFixed(2);
      // Whole art pixels (2 px), so the pixel z never lands between pixels.
      const x = 2 * Math.round(-2 + 5 * t);
      const y = 2 * Math.round(3 - 8 * t);
      z.style.transform = `translate(${x}px,${y}px)`;
    }
  };
  return {
    /** Back to the still sleeping pose. */
    clear() {
      for (const z of d.z) z.removeAttribute("style");
      d.pose(0);
    },
    set(running: boolean) {
      if (running && timer === undefined) {
        tick();
        timer = setInterval(tick, 1000 / FPS);
      } else if (!running && timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    },
  };
}

// ---------- Hearts ----------

/** The heart, one character per art pixel: X outline, o fill, h shine. Drawn at 2x like the dog. */
const HEART = [
  " XXX   XXX ",
  "XoooX XoooX",
  "XohooXooooX",
  "XohoooooooX",
  "XoooooooooX",
  " XoooooooX ",
  "  XoooooX  ",
  "   XoooX   ",
  "    XoX    ",
  "     X     ",
];
const HEART_INK: Record<string, string> = { X: "--terracotta-dark", o: "--terracotta", h: "--rose" };

/** A pixel heart on a canvas (sharp at any display scale), in the current theme's colours. */
function pixelHeart(): HTMLElement {
  const canvas = document.createElement("canvas");
  canvas.className = "dog-heart sprite sprite-rim";
  canvas.width = HEART[0].length;
  canvas.height = HEART.length;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  HEART.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (!HEART_INK[c]) return;
      ctx.fillStyle = css.getPropertyValue(HEART_INK[c]).trim();
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}

/** Sends a heart up from the dog's head, `dx` px off its middle. A one-off in 2px steps, not a loop. */
function floatHeart(footer: HTMLElement, dx = 0, delay = 0) {
  const heart = pixelHeart();
  footer.append(heart);
  heart
    .animate(
      [
        { transform: `translate(${dx}px, 0)`, opacity: delay ? 0 : 1 },
        { transform: `translate(${dx}px, -2px)`, opacity: 1, offset: 0.05 },
        { transform: `translate(${dx}px, -26px)`, opacity: 1, offset: 0.7 },
        { transform: `translate(${dx}px, -36px)`, opacity: 0 },
      ],
      { duration: 1400, delay, easing: "steps(18)", fill: "both" },
    )
    .finished.then(() => heart.remove(), () => heart.remove());
}

// ---------- Treats (gamify spec, section 4) ----------

/** When the dog has swallowed and starts to smile (the eat and feast moves in dog.ts). */
const SWALLOWED_MS = 1100;
/** Sideways offsets: one heart for a biscuit, five for a golden treat. */
const HEARTS = { biscuit: [0], golden: [0, -34, 30, -16, 14] };

/** Whether a point of the window is on the (visible) dog. */
export function dogAt(x: number, y: number): boolean {
  if (!dog || dog.footer.hidden) return false;
  const r = dog.tricks.element.getBoundingClientRect();
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
}

/** A treat is held over the dog (it opens its mouth), or was taken away again. */
export function dogMouth(open: boolean) {
  dog?.tricks.mouth(open);
}

/** The dog eats a treat: chewing, sounds and hearts. Without animations, only the sounds. */
export function dogEat(golden: boolean) {
  if (!dog) return;
  const { footer, tricks, opts } = dog;
  sounds.eat(golden);
  if (!opts.motionOK() || !tricks.eat(golden)) return tricks.mouth(false);
  (golden ? HEARTS.golden : HEARTS.biscuit).forEach((dx, i) => floatHeart(footer, dx, SWALLOWED_MS + i * 160));
}

// ---------- Easter egg ----------

const NOTE_MS = 4500;
let lastNote: number | null = null;

/** Hop, heart and note. The note and sound play even with animations off; the movement doesn't. */
function petReward(footer: HTMLElement, tricks: Dog, motion: boolean) {
  const i = pickNote(lastNote);
  lastNote = i;
  footer.querySelectorAll(".dog-note, .dog-heart").forEach((el) => el.remove());
  const note = document.createElement("p");
  note.className = "dog-note";
  note.setAttribute("role", "status");
  note.textContent = WALAE_NOTES[i];
  footer.append(note);
  sounds.love();
  if (motion) {
    tricks.pet();
    floatHeart(footer);
    note.animate({ opacity: [0, 1] }, { duration: 160, easing: "steps(4)" });
  }
  setTimeout(() => {
    if (!note.isConnected) return;
    if (!motion) return note.remove();
    note.animate({ opacity: [1, 0] }, { duration: 300, easing: "steps(4)", fill: "forwards" }).finished.then(
      () => note.remove(),
      () => note.remove(),
    );
  }, NOTE_MS);
}

interface DogOptions {
  /** Animations allowed (app setting and system "reduce motion"). */
  motionOK: () => boolean;
  surprisesOn: () => boolean;
}

let dog: { footer: HTMLElement; tricks: Dog; opts: DogOptions } | null = null;

/** Mounts the dog once into its footer. Settings shows or hides the footer. */
export function setupDog(footer: HTMLElement, opts: DogOptions) {
  const tricks = mountDog(footer, opts.motionOK);
  const button = tricks.element;
  // Never in the Tab order, and a click doesn't pull focus out of a field being typed in.
  button.tabIndex = -1;
  button.addEventListener("mousedown", (e) => e.preventDefault());
  const pets = createPetCounter();
  button.addEventListener("click", () => {
    if (pets.click()) petReward(footer, tricks, opts.motionOK());
  });

  dog = { footer, tricks, opts };
  const loop = sleepingLoop(tricks);

  // Runs only while someone is around: not when Nook isn't the active window, after IDLE_MS
  // without input, when the dog is hidden, or when animations are off.
  let idle = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = () => {
    const motion = opts.motionOK();
    const running = motion && !idle && !footer.hidden && document.hasFocus();
    if (!running) loop.clear();
    loop.set(running);
  };
  const active = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      idle = true;
      update();
    }, IDLE_MS);
    if (idle) {
      idle = false;
      update();
    }
  };
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel"]) {
    window.addEventListener(type, active, { passive: true, capture: true });
  }
  window.addEventListener("focus", () => (active(), update()));
  window.addEventListener("blur", update);
  // Settings hides the footer or turns animations off (the no-motion class): follow both.
  const watch = new MutationObserver(update);
  watch.observe(footer, { attributes: true, attributeFilter: ["hidden"] });
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  active();
  update();
}

/**
 * A head tilt or a yawn with a short twinkle. Skipped when surprises, animations or the dog are off,
 * while the dog is already doing something, and while the quick capture window is open.
 */
export async function dogSurprise(kind: Surprise): Promise<void> {
  if (!dog) return;
  const { footer, tricks, opts } = dog;
  if (!opts.surprisesOn() || !opts.motionOK() || footer.hidden || tricks.busy()) return;
  const capture = await Window.getByLabel("capture");
  if (capture && (await capture.isVisible().catch(() => false))) return;
  if (kind === "tilt" ? tricks.tilt() : tricks.yawn()) sounds.surprise();
}
