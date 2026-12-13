// Today's jar: one pebble per finished task. Pixel art (docs/design/pixel/manifest.md), on a canvas
// at 2x: the faint glass, then the pebbles, then the jar's outline, lid and shine on top.
const BACK = new URL("../assets/pixel/jar-back.png", import.meta.url).href;
const FRONT = new URL("../assets/pixel/jar-front.png", import.meta.url).href;
const W = 48;
const H = 64;
const COLORS = ["#C98B5B", "#8FA583", "#E3B566", "#D4A0A0", "#B9A58F"];
export const CAPACITY = 40;
export type Pebble = { id: string; big?: boolean };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Where pebble i rests (art pixels, top-left): four a row from the jar's floor up, odd rows offset. */
function slot(i: number, h: number): [number, number] {
  const row = Math.floor(i / 4);
  const col = i % 4;
  const offset = row % 2 ? (col === 3 ? -2 : 2) : 0;
  const x = 13 + col * 5 + offset + (h % 3) - 1;
  return [Math.max(12, Math.min(29, x)), 50 - row * 3 - ((h >>> 3) % 2)];
}

const shade = (hex: string, k: number) =>
  "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0")).join("");

/** A pebble: 6x4 art pixels (8x5 for a big task), outlined, with one highlight pixel. */
function drawPebble(c: CanvasRenderingContext2D, x: number, y: number, fill: string, big: boolean) {
  const w = big ? 8 : 6;
  const h = big ? 5 : 4;
  c.fillStyle = shade(fill, 0.55);
  c.fillRect(x + 1, y, w - 2, 1);
  c.fillRect(x, y + 1, w, h - 2);
  c.fillRect(x + 1, y + h - 1, w - 2, 1);
  c.fillStyle = fill;
  c.fillRect(x + 1, y + 1, w - 2, h - 2);
  c.fillStyle = shade(fill, 1.25);
  c.fillRect(x + 1, y + 1, 1, 1);
}

/** The drop: falls in 75% of the time, bounces 2 pixels, lands (as the pebble sound expects). */
const DROP_MS = 420;
function dropOffset(t: number, fall: number): number {
  if (t < 0.75) return -fall * (1 - (t / 0.75) ** 2);
  if (t < 0.88) return -2 * ((t - 0.75) / 0.13);
  return -2 * (1 - (t - 0.88) / 0.12);
}

export function mountJar(parent: HTMLElement, animationsOn: () => boolean = () => true) {
  const box = document.createElement("div");
  box.className = "jar";
  box.setAttribute("role", "img");
  const canvas = document.createElement("canvas");
  canvas.className = "sprite";
  canvas.width = W;
  canvas.height = H;
  const more = document.createElement("span");
  more.className = "jar-more";
  box.append(canvas, more);
  parent.append(box);

  const ctx = canvas.getContext("2d")!;
  const back = new Image();
  const front = new Image();
  let ready = false;
  let current: Pebble[] = [];
  /** Pebbles still falling: id → start time. */
  const falling = new Map<string, number>();
  let frame = 0;

  function draw(now = performance.now()) {
    if (!ready) return;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(back, 0, 0);
    current.slice(0, CAPACITY).forEach((p, i) => {
      const h = hash(p.id);
      const [x, y] = slot(i, h);
      const start = falling.get(p.id);
      let dy = 0;
      if (start !== undefined) {
        const t = (now - start) / DROP_MS;
        if (t >= 1) falling.delete(p.id);
        else dy = Math.round(dropOffset(t, y - 6));
      }
      drawPebble(ctx, x - (p.big ? 1 : 0), y + dy - (p.big ? 1 : 0), COLORS[h % COLORS.length], !!p.big);
    });
    ctx.drawImage(front, 0, 0);
    if (falling.size) frame = requestAnimationFrame(draw);
  }
  let loaded = 0;
  back.onload = front.onload = () => {
    ready = ++loaded === 2;
    draw();
  };
  back.src = BACK;
  front.src = FRONT;

  let shown: Set<string> | null = null; // null: nothing drawn yet, so the first fill doesn't drop

  /** Pass today's finished tasks, oldest first. Only new pebbles drop; returns their ids. */
  function set(pebbles: Pebble[]): string[] {
    const motion = animationsOn() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dropped = shown ? pebbles.slice(0, CAPACITY).filter((p) => !shown!.has(p.id)).map((p) => p.id) : [];
    current = pebbles;
    shown = new Set(pebbles.map((p) => p.id));
    for (const id of falling.keys()) if (!shown.has(id)) falling.delete(id);
    const now = performance.now();
    if (motion) for (const id of dropped) falling.set(id, now);
    cancelAnimationFrame(frame);
    draw(now);
    more.textContent = pebbles.length > CAPACITY ? `+${pebbles.length - CAPACITY}` : "";
    box.setAttribute("aria-label", `Today's jar: ${pebbles.length} ${pebbles.length === 1 ? "pebble" : "pebbles"}`);
    return dropped;
  }

  function wobble() {
    if (!animationsOn() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.animate([0, -6, 5, -3, 2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 900 });
  }

  return { element: box, set, wobble };
}
