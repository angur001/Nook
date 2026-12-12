// Plays the dog's sleeping loop (breathing, nodding, drifting z's) from a slow timer instead of
// endless CSS animations. A CSS loop makes the page produce a frame every refresh; without the GPU
// that costs real CPU. Here nothing runs between ticks. The wake-up animation stays in CSS.
// The poses follow dog.ts's nd-breathe, nd-nod and nd-z keyframes.

const CYCLE_MS = 3500;
const Z2_DELAY_MS = 1200;

/** 0 → 1 → 0 over one cycle, eased like ease-in-out. */
const wave = (t: number) => (1 - Math.cos(2 * Math.PI * t)) / 2;
const phase = (ms: number) => (((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS) / CYCLE_MS;

function zPose(t: number) {
  const opacity = t < 0.4 ? t / 0.4 : (1 - t) / 0.6;
  return { opacity: opacity.toFixed(2), transform: `translate(${(-4 + 10 * t).toFixed(1)}px,${(6 - 16 * t).toFixed(1)}px)` };
}

export function dogIdleLoop(svg: SVGSVGElement, fps: number) {
  const body = svg.querySelector<SVGElement>(".body")!;
  const head = svg.querySelector<SVGElement>(".head")!;
  const [z1, z2] = svg.querySelectorAll<SVGElement>(".z");
  let timer: ReturnType<typeof setInterval> | undefined;
  const start = performance.now();

  const tick = () => {
    if (svg.classList.contains("awake")) return clear(); // CSS owns the wake-up
    const now = performance.now() - start;
    const s = wave(phase(now));
    body.style.transform = `scale(${(1 + 0.02 * s).toFixed(4)},${(1 + 0.05 * s).toFixed(4)})`;
    head.style.transform = `translateY(${(-1.2 * s).toFixed(2)}px)`;
    for (const [z, delay] of [[z1, 0], [z2, Z2_DELAY_MS]] as const) {
      const p = zPose(phase(now - delay));
      z.style.opacity = p.opacity;
      z.style.transform = p.transform;
    }
  };
  const clear = () => {
    for (const el of [body, head, z1, z2]) el.removeAttribute("style");
  };

  return {
    /** Runs the loop, or stops it and leaves the dog lying still. */
    set(running: boolean) {
      if (running && timer === undefined) {
        tick();
        timer = setInterval(tick, 1000 / fps);
      } else if (!running && timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    },
    clear,
  };
}
