// The treat basket: one biscuit per finished task, a golden bone for a big one. Drag a treat onto
// the dog to feed it. Pixel art (docs/design/pixel/manifest.md) on a canvas at 2x: the whole basket,
// then the treats, then the basket's front again so they sit inside it.
// Dragging uses pointer events: HTML drag and drop is unreliable inside Tauri's web views.
import { motionOK } from "./effects.ts";
import { dogAt, dogMouth } from "./dog-host.ts";
import { sounds } from "./sounds.ts";
import { treatPile, type Treat } from "../model.ts";

const BACK = new URL("../assets/pixel/basket-back.png", import.meta.url).href;
const FRONT = new URL("../assets/pixel/basket-front.png", import.meta.url).href;
const BISCUIT = new URL("../assets/pixel/treat.png", import.meta.url).href;
const GOLDEN = new URL("../assets/pixel/treat-golden.png", import.meta.url).href;

const W = 56;
const H = 64;
/** The basket stands at the bottom of the canvas; the room above it is for the pile. */
const BASKET_Y = 16;
/** Treat sprites are square, this many art pixels a side. */
const TREAT = 20;
const SCALE = 2;
/** Where each treat's centre rests (canvas art pixels), from the bottom of the pile up. */
const SLOTS: [number, number][] = [
  [28, 35], [17, 34], [39, 34], [22, 30], [34, 30], [28, 26], [17, 26], [39, 26], [23, 22], [33, 22], [28, 17],
];
const CAPACITY = SLOTS.length;

/** The drop: falls in 75% of the time, bounces 2 pixels, lands (as the treat sound expects). */
const DROP_MS = 420;
function dropOffset(t: number, fall: number): number {
  if (t < 0.75) return -fall * (1 - (t / 0.75) ** 2);
  if (t < 0.88) return -2 * ((t - 0.75) / 0.13);
  return -2 * (1 - (t - 0.88) / 0.12);
}

const load = (src: string) => {
  const img = new Image();
  img.src = src;
  return img;
};

// ---------- Dragging ----------
// Kept outside the basket: coming back to the window redraws Today, and a drag must survive that.

interface Drag {
  treat: Treat;
  pointerId: number;
  ghost: HTMLCanvasElement;
  overDog: boolean;
  end: () => void;
}
let drag: Drag | null = null;
/** The basket on screen, if Today is open. */
let current: { redraw: () => void; home: (id: string) => DOMRect | null; feed: (t: Treat) => void } | null = null;

const ghostAt = (x: number, y: number) =>
  `translate(${Math.round(x - (TREAT * SCALE) / 2)}px, ${Math.round(y - (TREAT * SCALE) / 2)}px)`;

function startDrag(treat: Treat, sprite: HTMLImageElement, e: PointerEvent) {
  cancelDrag();
  const ghost = document.createElement("canvas");
  ghost.className = "treat-ghost sprite sprite-rim";
  ghost.width = ghost.height = TREAT;
  ghost.setAttribute("aria-hidden", "true");
  ghost.getContext("2d")!.drawImage(sprite, 0, 0);
  ghost.style.transform = ghostAt(e.clientX, e.clientY);
  document.body.append(ghost);
  const root = document.documentElement;
  root.classList.add("dragging-treat");
  // On the root, not the basket: a redraw would detach the basket and lose the capture.
  try {
    root.setPointerCapture(e.pointerId);
  } catch {
    // The pointer is already gone; the next move notices and cancels.
  }

  const listeners = new AbortController();
  const on = { capture: true, signal: listeners.signal };
  const d: Drag = {
    treat,
    pointerId: e.pointerId,
    ghost,
    overDog: false,
    end() {
      listeners.abort();
      root.classList.remove("dragging-treat");
      if (root.hasPointerCapture(d.pointerId)) root.releasePointerCapture(d.pointerId);
      drag = null;
    },
  };
  drag = d;

  window.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerId !== d.pointerId) return;
      if (!ev.buttons) return cancelDrag(); // released where we couldn't see it
      ghost.style.transform = ghostAt(ev.clientX, ev.clientY);
      const over = dogAt(ev.clientX, ev.clientY);
      if (over !== d.overDog) {
        d.overDog = over;
        dogMouth(over);
      }
    },
    on,
  );
  window.addEventListener(
    "pointerup",
    (ev) => {
      if (ev.pointerId !== d.pointerId) return;
      if (!dogAt(ev.clientX, ev.clientY)) return cancelDrag();
      d.end();
      ghost.remove();
      current?.feed(treat); // not the basket it came from: that one may have been redrawn
    },
    on,
  );
  window.addEventListener("pointercancel", (ev) => ev.pointerId === d.pointerId && cancelDrag(), on);
  window.addEventListener("blur", cancelDrag, { signal: listeners.signal });
  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      cancelDrag();
    },
    on,
  );
  sounds.pickTreat();
  current?.redraw();
}

/** Lets go of the treat: it glides back to its place in the basket. */
export function cancelDrag() {
  if (!drag) return;
  const { treat, ghost, overDog, end } = drag;
  end();
  if (overDog) dogMouth(false);
  const home = current?.home(treat.id);
  const finish = () => {
    ghost.remove();
    returning.delete(treat.id);
    current?.redraw();
  };
  if (!home || !motionOK()) return finish();
  returning.add(treat.id);
  ghost
    .animate([{ transform: ghost.style.transform }, { transform: ghostAt(home.x, home.y) }], { duration: 200, easing: "ease-out", fill: "forwards" })
    .finished.then(finish, finish);
}

/** Treats gliding back: still drawn as ghosts, not in the basket. */
const returning = new Set<string>();

// ---------- The basket ----------

interface BasketOptions {
  /** Give this treat to the dog: the owner updates the data, then calls set(). */
  feed: (t: Treat) => void;
}

export function mountBasket(parent: HTMLElement, opts: BasketOptions) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "basket";
  const canvas = document.createElement("canvas");
  canvas.className = "sprite sprite-rim";
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute("aria-hidden", "true");
  const more = document.createElement("span");
  more.className = "basket-more";
  more.setAttribute("aria-hidden", "true");
  button.append(canvas, more);
  button.title = "Drag a treat to the dog";
  parent.append(button);

  const ctx = canvas.getContext("2d")!;
  const images = { back: load(BACK), front: load(FRONT), biscuit: load(BISCUIT), golden: load(GOLDEN) };
  const sprite = (t: Treat) => (t.golden ? images.golden : images.biscuit);
  let ready = false;
  let treats: Treat[] = [];
  /** The treats drawn, one per slot. */
  let pile: Treat[] = [];
  /** Treats still falling: id → start time. */
  const falling = new Map<string, number>();
  let frame = 0;

  function draw(now = performance.now()) {
    if (!ready) return;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(images.back, 0, BASKET_Y);
    pile.forEach((t, i) => {
      if (drag?.treat.id === t.id || returning.has(t.id)) return;
      const [x, y] = SLOTS[i];
      const start = falling.get(t.id);
      let dy = 0;
      if (start !== undefined) {
        const p = (now - start) / DROP_MS;
        if (p >= 1) falling.delete(t.id);
        else dy = Math.round(dropOffset(p, y));
      }
      ctx.drawImage(sprite(t), x - TREAT / 2, y - TREAT / 2 + dy);
    });
    ctx.drawImage(images.front, 0, BASKET_Y);
    if (falling.size) frame = requestAnimationFrame(draw);
  }
  const redraw = () => {
    cancelAnimationFrame(frame);
    draw();
  };
  void Promise.all(Object.values(images).map((i) => i.decode())).then(() => {
    ready = true;
    redraw();
  }, console.error);

  /** The middle of a treat's slot, in window pixels. */
  function home(id: string): DOMRect | null {
    const i = pile.findIndex((t) => t.id === id);
    if (i < 0 || !canvas.isConnected) return null;
    const r = canvas.getBoundingClientRect();
    const [x, y] = SLOTS[i];
    return new DOMRect(r.x + x * SCALE, r.y + y * SCALE);
  }

  /** The visible treat closest to the pointer: pressing anywhere on the basket takes one. */
  function nearest(e: PointerEvent): Treat | null {
    const r = canvas.getBoundingClientRect();
    const px = (e.clientX - r.x) / SCALE;
    const py = (e.clientY - r.y) / SCALE;
    let best: Treat | null = null;
    let bestD = Infinity;
    pile.forEach((t, i) => {
      if (returning.has(t.id)) return;
      const d = (SLOTS[i][0] - px) ** 2 + (SLOTS[i][1] - py) ** 2;
      // On a tie the later one wins: it lies on top.
      if (d <= bestD) [best, bestD] = [t, d];
    });
    return best;
  }

  button.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !ready || drag) return;
    const t = nearest(e);
    if (t) startDrag(t, sprite(t), e);
  });
  // A press doesn't pull focus out of a field being typed in.
  button.addEventListener("mousedown", (e) => e.preventDefault());
  // Keyboard only (Enter or Space; detail is 0): feeds the oldest biscuit, golden treats last.
  button.addEventListener("click", (e) => {
    if (e.detail === 0 && treats.length && !drag) opts.feed(treatPile(treats, treats.length)[0]);
  });

  let shown: Set<string> | null = null; // null: nothing drawn yet, so the first fill doesn't drop

  /** Pass the uneaten treats, oldest first. Only new ones drop; returns them. */
  function set(next: Treat[]): Treat[] {
    const dropped = shown ? next.filter((t) => !shown!.has(t.id)) : [];
    treats = [...next];
    pile = treatPile(treats, CAPACITY);
    shown = new Set(next.map((t) => t.id));
    for (const id of falling.keys()) if (!shown.has(id)) falling.delete(id);
    if (motionOK()) for (const t of dropped) if (pile.includes(t)) falling.set(t.id, performance.now());
    redraw();
    more.textContent = treats.length > CAPACITY ? `+${treats.length - CAPACITY}` : "";
    const n = treats.length;
    const golden = treats.filter((t) => t.golden).length;
    button.classList.toggle("empty-basket", n === 0);
    button.tabIndex = n ? 0 : -1;
    button.setAttribute("aria-disabled", String(n === 0));
    button.setAttribute(
      "aria-label",
      n === 0
        ? "Treat basket: empty"
        : `Treat basket: ${n} ${n === 1 ? "treat" : "treats"}${golden ? `, ${golden} golden` : ""}. Press Enter to feed the dog`,
    );
    return dropped;
  }

  function wobble() {
    if (!motionOK()) return;
    button.animate([0, -6, 5, -3, 2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 900 });
  }

  current = { redraw, home, feed: opts.feed };
  return { element: button, set, wobble };
}
