// All Nook sounds, synthesised with the Web Audio API (no audio files).
// The audio context is created when the window is first idle (warmUp) or on first use, and suspended shortly after the last sound,
// so nothing runs while the app is idle. Volume and on/off come from the app settings.

export interface FxSettings {
  animations: boolean;
  sound: boolean;
  /** 0..1 */
  volume: number;
}

let getSettings: () => FxSettings = () => ({ animations: true, sound: true, volume: 0.6 });

export function configureFx(fn: () => FxSettings) {
  getSettings = fn;
}

export function fxSettings(): FxSettings {
  return getSettings();
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/** Creates the context once. False when there is no audio device. */
function ensureContext(): boolean {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    return true;
  } catch {
    return false; // No audio device: rewards stay silent.
  }
}

/**
 * Creates the context ahead of the first sound and suspends it at once. Creating it costs
 * 15-100 ms (the system may wake the audio device), which otherwise lands on the first tick of
 * the session. Call it once the window is idle after startup.
 */
export function warmUp(): void {
  const s = getSettings();
  if (ctx || !s.sound || s.volume <= 0 || !ensureContext()) return;
  if (ctx!.state === "running") void ctx!.suspend();
}

/** warmUp once the window has nothing else to do (requestIdleCallback is missing on some WebKitGTK). */
export function warmUpWhenIdle(): void {
  if ("requestIdleCallback" in window) requestIdleCallback(() => warmUp(), { timeout: 3000 });
  else setTimeout(warmUp, 1500);
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  const s = getSettings();
  if (!s.sound || s.volume <= 0 || !ensureContext() || !ctx) return null;
  if (ctx.state === "suspended") void ctx.resume();
  master!.gain.value = Math.min(1, Math.max(0, s.volume));
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => void ctx?.suspend(), 4000);
  return { ctx, out: master! };
}

function tone(freq: number, delay: number, length: number, type: OscillatorType = "sine", level = 0.3, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const { ctx, out } = a;
  const t = ctx.currentTime + 0.01 + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

let noise: AudioBuffer | null = null;

/** A short burst of filtered noise: one bite of something crunchy. */
function crunch(delay: number, length: number, freq: number, level: number) {
  const a = audio();
  if (!a) return;
  const { ctx, out } = a;
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.3), ctx.sampleRate);
    const samples = noise.getChannelData(0);
    // Held for a few samples at a time and broken up, so it crackles instead of hissing.
    let v = 0;
    for (let i = 0; i < samples.length; i++) {
      if (i % 6 === 0) v = Math.random() < 0.45 ? Math.random() * 2 - 1 : 0;
      samples[i] = v;
    }
  }
  const t = ctx.currentTime + 0.01 + delay;
  const src = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = 0.8;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(band).connect(gain).connect(out);
  src.start(t, Math.random() * 0.1);
  src.stop(t + length + 0.02);
}

// Major pentatonic: every combo step sounds good after the one before.
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16];
const note = (base: number, semitones: number) => base * 2 ** (semitones / 12);

export const sounds = {
  /** Wooden pop. step 0..7 is the combo level. */
  pop(step = 0) {
    const f = note(392, STEPS[Math.min(step, STEPS.length - 1)]);
    tone(f * 1.6, 0, 0.09, "triangle", 0.35, f);
    tone(f * 2, 0.02, 0.16, "sine", 0.12);
  },
  /** Deeper, weightier pop for a big task. */
  thud(step = 0) {
    tone(150, 0, 0.22, "sine", 0.55, 60);
    sounds.pop(step);
  },
  /** A treat landing in the basket (timed to the end of its drop): a soft tap, with a chime if golden. */
  treat(golden = false) {
    const f = 620 + Math.random() * 120;
    tone(f, 0.28, 0.07, "triangle", 0.16, f * 0.6);
    if (golden) [1318.5, 1975.5].forEach((n, i) => tone(n, 0.32 + i * 0.08, 0.35, "sine", 0.1));
  },
  /** Taking a treat out of the basket. */
  pickTreat() {
    tone(520, 0, 0.06, "triangle", 0.14, 780);
  },
  /** The dog eating, timed to its three bites (dog.ts), then a happy note; a golden treat sparkles. */
  eat(golden = false) {
    [0.1, 0.38, 0.66].forEach((at, i) => {
      crunch(at, 0.12, (golden ? 1900 : 1500) - i * 180, 0.6);
      if (golden) crunch(at + 0.06, 0.09, 2800, 0.35);
      tone(170 - i * 12, at, 0.08, "sine", 0.2, 110);
    });
    if (!golden) {
      tone(523.25, 1.1, 0.22, "triangle", 0.18);
      tone(659.25, 1.22, 0.35, "triangle", 0.18);
      return;
    }
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => tone(f, 1.1 + i * 0.08, 0.45, "triangle", 0.17));
    [2093, 2637, 3136].forEach((f, i) => tone(f, 1.62 + i * 0.09, 0.5, "sine", 0.05));
  },
  checkpoint() {
    tone(523.25, 0, 0.35);
    tone(783.99, 0.13, 0.5);
  },
  /** Twinkle for a dog surprise. */
  surprise() {
    [1046.5, 1318.5, 1568].forEach((f, i) => tone(f, i * 0.07, 0.25, "sine", 0.14));
  },
  /** Easter egg (a run of pets): two soft heartbeats, then a warm rising sparkle. */
  love() {
    for (const at of [0, 0.42]) {
      tone(95, at, 0.13, "sine", 0.5, 60);
      tone(80, at + 0.15, 0.17, "sine", 0.4, 52);
    }
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.85 + i * 0.09, 0.5, "triangle", 0.16));
    tone(1568, 1.35, 0.7, "sine", 0.08);
    tone(2093, 1.45, 0.6, "sine", 0.05);
  },
  /** Rising melody when the Today list is cleared. */
  allDone() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.12, 0.6, "triangle", 0.22));
  },
};
