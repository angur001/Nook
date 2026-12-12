// Hosts dog.ts in the main window: mounting, the sleeping loop and surprise tricks.
//
// The sleeping loop (breathing, nodding, drifting z's) is played from a slow timer instead of
// dog.ts's endless CSS animations: a CSS loop makes the page produce a frame every refresh, and
// without the GPU that costs 18-38% of a core (the timer: about 1.5%). Wake-up, spin and leaf
// stay in CSS. The loop only runs while someone is around.
import { Window } from "@tauri-apps/api/window";
import { mountDog } from "./dog.ts";
import { sounds } from "./sounds.ts";
import type { Surprise } from "./rewards.ts";

const FPS = 4;
const IDLE_MS = 20_000;
const CYCLE_MS = 3500;
const Z2_DELAY_MS = 1200;
/** Classes dog.ts uses while a CSS animation owns the pose. */
const BUSY = ["awake", "spin", "leaf"];

/** 0 → 1 → 0 over one cycle, eased like ease-in-out. Poses follow dog.ts's nd-breathe, nd-nod, nd-z. */
const wave = (t: number) => (1 - Math.cos(2 * Math.PI * t)) / 2;
const phase = (ms: number) => (((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS) / CYCLE_MS;

function sleepingLoop(svg: SVGSVGElement) {
  const body = svg.querySelector<SVGElement>(".body")!;
  const head = svg.querySelector<SVGElement>(".head")!;
  const [z1, z2] = svg.querySelectorAll<SVGElement>(".z");
  let timer: ReturnType<typeof setInterval> | undefined;
  const start = performance.now();

  const clear = () => {
    for (const el of [body, head, z1, z2]) el.removeAttribute("style");
  };
  const tick = () => {
    if (BUSY.some((c) => svg.classList.contains(c))) return clear(); // CSS owns the pose
    const now = performance.now() - start;
    const s = wave(phase(now));
    body.style.transform = `scale(${(1 + 0.02 * s).toFixed(4)},${(1 + 0.05 * s).toFixed(4)})`;
    head.style.transform = `translateY(${(-1.2 * s).toFixed(2)}px)`;
    for (const [z, delay] of [[z1, 0], [z2, Z2_DELAY_MS]] as const) {
      const t = phase(now - delay);
      z.style.opacity = (t < 0.4 ? t / 0.4 : (1 - t) / 0.6).toFixed(2);
      z.style.transform = `translate(${(-4 + 10 * t).toFixed(1)}px,${(6 - 16 * t).toFixed(1)}px)`;
    }
  };
  return {
    clear,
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

interface DogOptions {
  /** Animations allowed (app setting and system "reduce motion"). */
  motionOK: () => boolean;
  surprisesOn: () => boolean;
}

let dog: { svg: SVGSVGElement; footer: HTMLElement; tricks: ReturnType<typeof mountDog>; opts: DogOptions } | null = null;

/** Mounts the dog once into its footer. Settings shows or hides the footer. */
export function setupDog(footer: HTMLElement, opts: DogOptions) {
  const tricks = mountDog(footer, opts.motionOK);
  const button = tricks.element;
  // Never in the Tab order, and a click doesn't pull focus out of a field being typed in.
  button.tabIndex = -1;
  button.addEventListener("mousedown", (e) => e.preventDefault());

  const svg = button.querySelector("svg")!;
  dog = { svg, footer, tricks, opts };
  const loop = sleepingLoop(svg);
  button.addEventListener("click", () => {
    if (svg.classList.contains("awake")) loop.clear(); // hand the pose to the CSS wake-up at once
  });

  // Runs only while someone is around: not when Nook isn't the active window, after IDLE_MS
  // without input, when the dog is hidden, or when animations are off.
  let idle = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = () => {
    const motion = opts.motionOK();
    if (!motion) loop.clear();
    loop.set(motion && !idle && !footer.hidden && document.hasFocus());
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
 * A spin or a leaf with a short twinkle. Skipped when surprises, animations or the dog are off,
 * while the dog is already doing something, and while the quick capture window is open.
 */
export async function dogSurprise(kind: Surprise): Promise<void> {
  if (!dog) return;
  const { svg, footer, tricks, opts } = dog;
  if (!opts.surprisesOn() || !opts.motionOK() || footer.hidden) return;
  if (BUSY.some((c) => svg.classList.contains(c))) return;
  const capture = await Window.getByLabel("capture");
  if (capture && (await capture.isVisible().catch(() => false))) return;
  if (kind === "spin") tricks.spin();
  else tricks.leaf();
  if (BUSY.some((c) => svg.classList.contains(c))) sounds.surprise();
}
