// Reward animations. Everything runs on short-lived elements in a layer that ignores the
// pointer, so input is never blocked, and each element removes itself when done.
import { h, toast } from "../dom.ts";
import { fxSettings, sounds } from "./sounds.ts";
import { isDark } from "../theme.ts";

// Lighter pieces in the dark theme so they stay visible on cocoa.
const COLORS = ["#A85A3C", "#8FA583", "#E3B566", "#D4A0A0", "#C97F5E"];
const COLORS_DARK = ["#D98A68", "#9DB58F", "#E8C27A", "#D9A9A9", "#E0A07E"];
const LEAVES = ["#8FA583", "#7E9672", "#A3B897"];
const LEAVES_DARK = ["#9DB58F", "#B3C8A6", "#8CA77E"];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Animations allowed by both the app setting and the system "reduce motion" preference. */
export function motionOK(): boolean {
  return fxSettings().animations && !reduceMotion.matches;
}

/** Turns CSS transitions and keyframe animations off when motion is not wanted. Call when settings change. */
export function applyMotionClass() {
  document.documentElement.classList.toggle("no-motion", !motionOK());
}
reduceMotion.addEventListener("change", applyMotionClass);

let layer: HTMLElement | null = null;
function fxLayer(): HTMLElement {
  if (!layer || !layer.isConnected) {
    layer = h("div", { class: "fx-layer", "aria-hidden": "true" });
    document.body.append(layer);
  }
  return layer;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

type Shape = "dot" | "strip" | "leaf" | "sparkle";

interface BurstOptions {
  count: number;
  shapes: readonly Shape[];
  /** Launch speed in px (distance travelled). */
  power: [number, number];
  /** Direction range in degrees, 0 = up. */
  angle: [number, number];
  duration: [number, number];
  gravity: number;
  size?: [number, number];
}

function burst(x: number, y: number, o: BurstOptions) {
  const root = fxLayer();
  for (let i = 0; i < o.count; i++) {
    const shape = pick(o.shapes);
    const size = rand(...(o.size ?? [6, 10]));
    const color = shape === "leaf" ? pick(isDark() ? LEAVES_DARK : LEAVES) : pick(isDark() ? COLORS_DARK : COLORS);
    const el = h("span", { class: `fx-piece fx-${shape}` }, shape === "sparkle" ? "✦" : null);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty("--size", `${size}px`);
    el.style.color = color;
    if (shape !== "sparkle") el.style.background = color;
    root.append(el);

    const a = (rand(...o.angle) * Math.PI) / 180;
    const dist = rand(...o.power);
    const dx = Math.sin(a) * dist;
    const dy = -Math.cos(a) * dist;
    const spin = rand(-540, 540);
    const anim = el.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.6) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.75}px), calc(-50% + ${dy * 0.75}px)) scale(1) rotate(${spin * 0.6}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + o.gravity}px)) scale(0.8) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: rand(...o.duration), easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
    anim.onfinish = () => el.remove();
    anim.oncancel = () => el.remove();
  }
}

function center(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// ---------- Task completed ----------

export interface Completion {
  big: boolean;
  /** Combo step 0..7 (higher note). */
  step: number;
  /** False when the task was already rewarded today: no sound then (no farming). */
  rewarded: boolean;
}

/** Checkbox bounce, warm confetti (more for a big task), and a combo pop or thud. Under 1 s. */
export function taskCompleted(check: HTMLElement, c: Completion) {
  if (c.rewarded) {
    if (c.big) sounds.thud(c.step);
    else sounds.pop(c.step);
  }
  if (!motionOK()) return;
  check.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.28)", offset: 0.35 },
      { transform: "scale(0.92)", offset: 0.65 },
      { transform: "scale(1)" },
    ],
    { duration: 380, easing: "ease-out" },
  );
  const { x, y } = center(check);
  burst(x, y, {
    count: Math.round(c.big ? rand(14, 18) : rand(6, 10)),
    shapes: pick([["dot", "strip"], ["dot", "strip", "leaf"], ["dot", "dot", "strip"]] as const),
    power: c.big ? [40, 84] : [26, 58],
    angle: pick([[-80, 80], [-60, 100], [-100, 60]] as const) as [number, number],
    duration: [550, 850],
    gravity: 26,
  });
}

/**
 * Lets a completed row stay ticked for a moment, then slides it away and calls `done`
 * (which redraws the list). Without motion, `done` runs at once.
 */
export function leaveRow(row: HTMLElement, done: () => void) {
  if (!motionOK()) return done();
  const height = row.offsetHeight;
  const anim = row.animate(
    [
      { opacity: 1, transform: "none", height: `${height}px` },
      { opacity: 1, transform: "none", height: `${height}px`, offset: 0.45 },
      { opacity: 0, transform: "translateX(18px)", height: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px" },
    ],
    { duration: 620, easing: "ease-in-out", fill: "forwards" },
  );
  anim.onfinish = done;
  anim.oncancel = done;
}

// ---------- Checkpoint saved ----------

/** Gentle pulse on the card, a small leaf or sparkle, and a two-note chime. Under 1 s. */
export function checkpointSaved(card: HTMLElement | null, withSound = true) {
  if (withSound) sounds.checkpoint();
  if (!card) return;
  if (!motionOK()) {
    toast("Checkpoint saved");
    return;
  }
  card.animate(
    [
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(143, 165, 131, 0.0)" },
      { transform: "scale(1.015)", boxShadow: "0 0 0 6px rgba(143, 165, 131, 0.28)", offset: 0.4 },
      { transform: "scale(1)", boxShadow: "0 0 0 12px rgba(143, 165, 131, 0)" },
    ],
    { duration: 750, easing: "ease-out" },
  );
  const r = card.getBoundingClientRect();
  burst(r.right - rand(18, 40), r.top + rand(8, 18), {
    count: Math.round(rand(3, 5)),
    shapes: pick([["leaf"], ["sparkle"], ["leaf", "sparkle"]] as const),
    power: [24, 48],
    angle: [-50, 50],
    duration: [650, 900],
    gravity: 10,
    size: [9, 13],
  });
}

// ---------- Today cleared ----------

const MESSAGES = [
  "Today's list is clear. Well done!",
  "All done for today. Time for a cup of tea?",
  "That's everything for today. Lovely work.",
  "Today: done. Be proud of that.",
  "List cleared! Enjoy the rest of your day.",
];

/** Bigger, short celebration with a warm message and a rising melody. Under 2.5 s. */
export function todayCleared() {
  sounds.allDone();
  const message = pick(MESSAGES);
  if (!motionOK()) {
    toast(message);
    return;
  }
  const banner = h("div", { class: "fx-banner", role: "status" }, h("span", { class: "fx-banner-sun" }, "☀"), message);
  fxLayer().append(banner);
  const anim = banner.animate(
    [
      { opacity: 0, transform: "translate(-50%, -40%) scale(0.85)" },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1.03)", offset: 0.14 },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.22 },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.82 },
      { opacity: 0, transform: "translate(-50%, -56%) scale(0.98)" },
    ],
    { duration: 2300, easing: "ease-out" },
  );
  anim.onfinish = () => banner.remove();

  const w = window.innerWidth;
  const y = window.innerHeight * 0.42;
  const spread = pick([[0.3, 0.7], [0.25, 0.5, 0.75], [0.35, 0.65]] as const);
  spread.forEach((fx, n) =>
    setTimeout(
      () =>
        burst(w * fx, y, {
          count: Math.round(rand(14, 20)),
          shapes: ["dot", "strip", "leaf", "sparkle", "dot"],
          power: [90, 200],
          angle: [-75, 75],
          duration: [1100, 1700],
          gravity: 140,
          size: [6, 11],
        }),
      n * 140,
    ),
  );
}
