// Reward sounds, synthesised with the Web Audio API (no audio files).
// The audio context is created on first use and suspended shortly after the last sound,
// so nothing runs while the app is idle.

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

function audio(): { ctx: AudioContext; out: GainNode; t: number } | null {
  const s = getSettings();
  if (!s.sound || s.volume <= 0) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
  } catch {
    return null; // No audio device: rewards stay silent.
  }
  if (ctx.state === "suspended") void ctx.resume();
  // Leave headroom; the sounds are meant to be soft.
  master!.gain.value = Math.min(1, Math.max(0, s.volume)) * 0.55;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => void ctx?.suspend(), 4000);
  return { ctx, out: master!, t: ctx.currentTime + 0.01 };
}

/** Random factor of 1 ± amount, so repeated sounds differ slightly. */
const vary = (x: number, amount: number) => x * (1 + (Math.random() * 2 - 1) * amount);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

interface ToneOptions {
  freq: number;
  start: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
}

function tone(ctx: AudioContext, out: AudioNode, o: ToneOptions) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.value = o.freq;
  const attack = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, o.start);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, o.start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
  osc.connect(g).connect(out);
  osc.start(o.start);
  osc.stop(o.start + o.dur + 0.05);
}

/** Soft wooden "pop": a quick falling knock plus a tiny filtered click. */
export function playPop() {
  const a = audio();
  if (!a) return;
  const { ctx, out, t } = a;

  const f = vary(480, 0.15);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.09);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.55, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + 0.18);

  const len = Math.floor(ctx.sampleRate * 0.025);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = vary(1700, 0.2);
  bp.Q.value = 2.5;
  const ng = ctx.createGain();
  ng.gain.value = 0.22;
  noise.connect(bp).connect(ng).connect(out);
  noise.start(t);
}

// C major pentatonic, C5 upwards: always consonant whatever is picked.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

function bell(ctx: AudioContext, out: AudioNode, freq: number, start: number, dur: number, gain: number) {
  tone(ctx, out, { freq, start, dur, gain, attack: 0.01 });
  tone(ctx, out, { freq: freq * 2, start, dur: dur * 0.5, gain: gain * 0.18, attack: 0.01 });
}

/** Gentle two-note chime, rising by a third, fourth or fifth from a random pentatonic note. */
export function playChime() {
  const a = audio();
  if (!a) return;
  const { ctx, out, t } = a;
  const i = Math.floor(Math.random() * 4);
  const j = i + pick([2, 3]);
  bell(ctx, out, PENTA[i], t, 0.9, 0.28);
  bell(ctx, out, PENTA[j], t + vary(0.13, 0.15), 1.1, 0.26);
}

/** Short rising melody for clearing the Today list. About 1.3 s. */
export function playMelody() {
  const a = audio();
  if (!a) return;
  const { ctx, out, t } = a;
  const shift = pick([0, 1, 2]);
  const steps = pick([
    [0, 1, 2, 3, 5],
    [0, 2, 3, 4, 5],
    [0, 1, 3, 4, 6],
  ]);
  steps.forEach((s, n) => {
    const last = n === steps.length - 1;
    const start = t + n * 0.11;
    const freq = PENTA[Math.min(s + shift, PENTA.length - 1)];
    tone(ctx, out, { freq, start, dur: last ? 0.85 : 0.3, type: "triangle", gain: last ? 0.24 : 0.2 });
    tone(ctx, out, { freq: freq * 2, start, dur: last ? 0.6 : 0.2, gain: 0.05 });
  });
}
