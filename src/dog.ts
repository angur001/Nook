// Nook dog: sleeps, wakes abruptly on click, goes back to sleep. No dependencies.
const CSS = `.nook-dog{overflow:visible}
.nook-dog .body{transform-origin:52px 88px;animation:nd-breathe 3.5s ease-in-out infinite}
.nook-dog .head{transform-origin:80px 74px;animation:nd-nod 3.5s ease-in-out infinite}
.nook-dog .z{animation:nd-z 3.5s ease-in-out infinite}
.nook-dog .z2{animation-delay:1.2s}
.nook-dog .open,.nook-dog .bang,.nook-dog .neck{opacity:0}
.nook-dog .neck{transform-origin:72px 72px}
.nook-dog .ear{transform-origin:69px 56px}
.nook-dog .tail{transform-origin:18px 70px}
.nook-dog .bang{transform-origin:110px 24px}
.nook-dog.awake .body{animation:nd-jolt 2.8s ease-in-out}
.nook-dog.awake .head{animation:nd-head 2.8s ease-in-out}
.nook-dog.awake .neck{animation:nd-neck 2.8s ease-in-out}
.nook-dog.awake .ear{animation:nd-ear 2.8s ease-in-out}
.nook-dog.awake .tail{animation:nd-tail 2.8s ease-in-out}
.nook-dog.awake .open{animation:nd-open 2.8s linear}
.nook-dog.awake .closed{animation:nd-closed 2.8s linear}
.nook-dog.awake .bang{animation:nd-bang 2.8s ease-out}
.nook-dog.awake .z{animation:none;opacity:0}
@keyframes nd-breathe{50%{transform:scale(1.02,1.05)}}
@keyframes nd-nod{50%{transform:translateY(-1.2px)}}
@keyframes nd-z{0%{opacity:0;transform:translate(-4px,6px)}40%{opacity:1}100%{opacity:0;transform:translate(6px,-10px)}}
@keyframes nd-jolt{0%,100%{transform:none}5%{transform:translateY(-7px) scale(.97,1.08)}11%{transform:translateY(0) scale(1.05,.95)}16%{transform:none}}
@keyframes nd-head{0%{transform:none}6%{transform:translateY(-30px)}10%{transform:translateY(-22px)}14%,28%{transform:translateY(-25px)}36%,46%{transform:translate(-5px,-25px) rotate(-10deg)}54%,62%{transform:translate(3px,-25px) rotate(9deg)}72%{transform:translateY(-20px) rotate(4deg)}90%{transform:translateY(2px)}100%{transform:none}}
@keyframes nd-neck{0%{opacity:0;transform:scaleY(0)}6%{opacity:1;transform:scaleY(1.15)}14%,72%{opacity:1;transform:scaleY(1)}90%{opacity:1;transform:scaleY(.15)}100%{opacity:0;transform:scaleY(0)}}
@keyframes nd-ear{0%,100%{transform:none}6%{transform:rotate(55deg)}12%{transform:rotate(-8deg)}18%,62%{transform:rotate(18deg)}85%{transform:none}}
@keyframes nd-tail{0%,100%{transform:none}8%{transform:rotate(-28deg)}16%,62%{transform:rotate(-8deg)}85%{transform:none}}
@keyframes nd-open{0%,71%{opacity:1}72%,76%{opacity:0}77%,80%{opacity:1}81%,100%{opacity:0}}
@keyframes nd-closed{0%,71%{opacity:0}72%,76%{opacity:1}77%,80%{opacity:0}81%,100%{opacity:1}}
@keyframes nd-bang{0%{opacity:0;transform:scale(.2)}8%{opacity:1;transform:scale(1.3)}14%,28%{opacity:1;transform:scale(1)}36%,100%{opacity:0;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.nook-dog *{animation:none!important}}
.nook-dog-button{background:none;border:0;padding:0;cursor:pointer;width:150px;line-height:0}
.nook-dog-button svg{width:100%;height:auto}
.nook-dog-paused *{animation-play-state:paused!important}`;

const SVG = `<svg class="nook-dog" viewBox="0 0 120 90" role="img" aria-label="Sleeping dog">
<g class="body"><ellipse cx="52" cy="66" rx="40" ry="22" fill="#C98B5B"/></g>
<path class="tail" d="M18 70Q22 90 60 84" fill="none" stroke="#8A5A3B" stroke-width="9" stroke-linecap="round"/>
<ellipse class="neck" cx="73" cy="56" rx="12" ry="22" fill="#C98B5B"/>
<g class="head"><circle cx="80" cy="66" r="18" fill="#C98B5B"/><ellipse cx="95" cy="71" rx="12" ry="8" fill="#F6E3C8"/><ellipse cx="105" cy="68" rx="4" ry="3" fill="#3E2F28"/>
<path class="closed" d="M82 63q4 4 8 0" fill="none" stroke="#3E2F28" stroke-width="2" stroke-linecap="round"/>
<g class="open"><circle cx="86" cy="61" r="4.2" fill="#3E2F28"/><circle cx="87.4" cy="59.6" r="1.3" fill="#FFFBF5"/></g>
<g class="ear"><ellipse cx="69" cy="66" rx="8" ry="15" transform="rotate(20 69 66)" fill="#8A5A3B"/></g></g>
<g fill="#9C877A" font-family="system-ui,sans-serif" font-weight="800"><text class="z" x="96" y="38" font-size="14">z</text><text class="z z2" x="108" y="24" font-size="11">z</text></g>
<g class="bang" fill="#C4704F"><rect x="108" y="6" width="5" height="14" rx="2.5"/><circle cx="110.5" cy="26" r="3"/></g>
</svg>`;

export function mountDog(parent: HTMLElement, animationsOn: () => boolean = () => true) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "nook-dog-button";
  button.setAttribute("aria-label", "Wake the dog");
  button.innerHTML = SVG;
  parent.append(button);

  const dog = button.querySelector("svg")!;
  button.addEventListener("click", () => {
    if (animationsOn()) dog.classList.add("awake"); // ignored while already awake
  });
  dog.addEventListener("animationend", (e) => {
    if (e.animationName === "nd-head") dog.classList.remove("awake");
  });
  document.addEventListener("visibilitychange", () => {
    button.classList.toggle("nook-dog-paused", document.hidden);
  });
  return button;
}
