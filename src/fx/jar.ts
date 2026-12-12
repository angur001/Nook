// Today's jar: one pebble per finished task. Colours come from the theme (styles.css .jar).
const NS = "http://www.w3.org/2000/svg";
const COLORS = ["#C98B5B", "#8FA583", "#E3B566", "#D4A0A0", "#B9A58F"];
export const CAPACITY = 40;
export type Pebble = { id: string; big?: boolean };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function mountJar(parent: HTMLElement, animationsOn: () => boolean = () => true) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 120 150");
  svg.setAttribute("role", "img");
  svg.classList.add("jar");
  svg.innerHTML = `<g class="pebbles"></g>
<path class="jar-glass" d="M32 24v10c-12 6-16 14-16 26v68c0 12 8 18 20 18h48c12 0 20-6 20-18V60c0-12-4-20-16-26V24" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
<rect x="28" y="16" width="64" height="9" rx="4.5" fill="currentColor"/>
<path class="jar-shine" d="M26 66v52" stroke-width="4" stroke-linecap="round" fill="none"/>
<text class="more" x="60" y="46" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor"></text>`;
  parent.append(svg);
  const layer = svg.querySelector(".pebbles")!;
  let shown: Set<string> | null = null; // null: nothing drawn yet, so the first fill doesn't drop

  /** Pass today's finished tasks, oldest first. Only new pebbles drop; returns their ids. */
  function set(pebbles: Pebble[]): string[] {
    const dropped: string[] = [];
    const motion = animationsOn() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    layer.replaceChildren();
    pebbles.slice(0, CAPACITY).forEach((p, i) => {
      const h = hash(p.id);
      const row = Math.floor(i / 5);
      const x = 30 + (i % 5) * 15 + (row % 2 ? 2 : -2) + (h % 3) - 1;
      const y = 138 - row * 11.5;
      const stone = document.createElementNS(NS, "ellipse");
      stone.setAttribute("cx", String(x));
      stone.setAttribute("cy", String(y));
      stone.setAttribute("rx", p.big ? "10" : "8");
      stone.setAttribute("ry", p.big ? "8.5" : "6.5");
      stone.setAttribute("fill", COLORS[h % COLORS.length]);
      layer.append(stone);
      if (shown && !shown.has(p.id)) {
        dropped.push(p.id);
        if (motion) {
          const from = `translateY(${8 - y}px)`;
          stone.animate(
            [{ transform: from, easing: "ease-in" }, { transform: "none", offset: 0.75 }, { transform: "translateY(-5px)", offset: 0.88 }, { transform: "none" }],
            { duration: 420 },
          );
        }
      }
    });
    shown = new Set(pebbles.map((p) => p.id));
    svg.querySelector(".more")!.textContent = pebbles.length > CAPACITY ? `+${pebbles.length - CAPACITY}` : "";
    svg.setAttribute("aria-label", `Today's jar: ${pebbles.length} ${pebbles.length === 1 ? "pebble" : "pebbles"}`);
    return dropped;
  }

  function wobble() {
    if (!animationsOn() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    svg.animate([0, -6, 5, -3, 2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 900 });
  }

  return { element: svg, set, wobble };
}
