// Pixel book spines for the shelf (art: docs/design/pixel/manifest.md). spine-tint.png holds four
// grey designs whose cover grey is white: multiplied by the project colour, the cover becomes that
// exact colour (so spineInk's contrast still holds). spine-keep.png holds the gold and white details,
// drawn over it untouched. Each design is cut into slices so any book size keeps them crisp.
const TINT = new URL("../assets/pixel/spine-tint.png", import.meta.url).href;
const KEEP = new URL("../assets/pixel/spine-keep.png", import.meta.url).href;

/** Every design spans rows 10-117 and 20 columns of the 128x128 sheets. */
const Y0 = 10;
const Y1 = 118;
const W0 = 20;
/** Per design (model.ts spineStyle): left edge x, end of its top decoration, start of its bottom one. */
const STYLES = [
  { x: 12, top: 42, bottom: 103 }, // label plate and bands
  { x: 40, top: 33, bottom: 95 }, // double bands
  { x: 68, top: 24, bottom: 107 }, // stars
  { x: 96, top: 40, bottom: 107 }, // label and star
];
/** A plain row of every design, repeated to make a book taller. */
const PLAIN = 60;

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = src;
  });
let sheets: Promise<[HTMLImageElement, HTMLImageElement]> | null = null;

/**
 * Finished spines by colour, design and size. Without it every visit to Projects redrew each book
 * from scratch (5 canvases and about 19 draws), about 14 ms for 40 books. Cleared when it grows
 * past MAX_CACHED, which only many colour or size changes in one session can reach.
 */
const cache = new Map<string, HTMLCanvasElement>();
const MAX_CACHED = 200;

function finished(tint: HTMLImageElement, keep: HTMLImageElement, color: string, st: (typeof STYLES)[number], w: number, h: number): HTMLCanvasElement {
  const key = `${color}|${st.x}|${w}x${h}`;
  let art = cache.get(key);
  if (art) return art;
  art = document.createElement("canvas");
  art.width = w;
  art.height = h;
  const c = art.getContext("2d")!;
  const shape = slice(tint, st, w, h);
  c.drawImage(shape, 0, 0);
  c.globalCompositeOperation = "multiply";
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(shape, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.drawImage(slice(keep, st, w, h), 0, 0);
  if (cache.size >= MAX_CACHED) cache.clear();
  cache.set(key, art);
  return art;
}

/**
 * One design at art size w x h: columns 0-4 and 15-19 kept and columns 4 and 15 repeated to widen
 * (they carry each band across), then the top and bottom slices kept and a plain row repeated.
 */
function slice(src: HTMLImageElement, style: (typeof STYLES)[number], w: number, h: number): HTMLCanvasElement {
  const H = Y1 - Y0;
  const wide = document.createElement("canvas");
  wide.width = w;
  wide.height = H;
  const g = wide.getContext("2d")!;
  g.imageSmoothingEnabled = false; // stretched slices stay whole pixels
  const extra = w - W0;
  const l = Math.floor(extra / 2);
  const r = extra - l;
  g.drawImage(src, style.x, Y0, 5, H, 0, 0, 5, H);
  g.drawImage(src, style.x + 4, Y0, 1, H, 5, 0, l, H);
  g.drawImage(src, style.x + 5, Y0, 10, H, 5 + l, 0, 10, H);
  g.drawImage(src, style.x + 15, Y0, 1, H, 15 + l, 0, r, H);
  g.drawImage(src, style.x + 15, Y0, 5, H, 15 + l + r, 0, 5, H);

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const o = out.getContext("2d")!;
  o.imageSmoothingEnabled = false;
  const top = style.top - Y0;
  const bottom = Y1 - style.bottom;
  o.drawImage(wide, 0, 0, w, top, 0, 0, w, top);
  o.drawImage(wide, 0, PLAIN - Y0, w, 1, 0, top, w, h - top - bottom);
  o.drawImage(wide, 0, style.bottom - Y0, w, bottom, 0, h - bottom, w, bottom);
  return out;
}

/**
 * A spine canvas for a book of width x height CSS pixels (drawn at 2x, so both are rounded down to
 * even), plus the room its decorations leave for the name: CSS pixels from the top and bottom.
 */
export function spineArt(color: string, style: number, width: number, height: number) {
  const st = STYLES[style % STYLES.length];
  const w = Math.floor(width / 2);
  const h = Math.floor(height / 2);
  const canvas = document.createElement("canvas");
  canvas.className = "spine-art";
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w * 2}px`;
  canvas.style.height = `${h * 2}px`;
  sheets ??= Promise.all([load(TINT), load(KEEP)]);
  void sheets.then(([tint, keep]) => canvas.getContext("2d")!.drawImage(finished(tint, keep, color, st, w, h), 0, 0));
  return { canvas, nameTop: (st.top - Y0) * 2 + 4, nameBottom: (Y1 - st.bottom) * 2 + 4 };
}
