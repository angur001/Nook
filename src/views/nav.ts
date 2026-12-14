import { h } from "../dom.ts";
import { icon } from "../icons.ts";
import { todayOpenCount } from "../model.ts";
import { go } from "../router.ts";
import { data } from "../store.ts";

/** The pixel house next to the title (docs/design/pixel/manifest.md). */
const LOGO = new URL("../assets/pixel/logo.png", import.meta.url).href;

/** App title plus the Projects / Today tabs and the Settings button. Extra elements go on the right. */
export function topNav(
  active: "projects" | "today" | "settings",
  ...right: (HTMLElement | null | false)[]
): HTMLElement {
  const count = todayOpenCount(data);
  const tab = (name: "projects" | "today", label: string, badge?: number) =>
    h(
      "button",
      {
        class: active === name ? "tab active" : "tab",
        "aria-current": active === name ? "page" : null,
        onclick: () => go({ name: name === "projects" ? "home" : "today" }),
      },
      label,
      badge ? h("span", { class: "badge" }, String(badge)) : null,
    );

  return h(
    "header",
    { class: "page-header" },
    h(
      "div",
      { class: "nav-left" },
      h("span", { class: "app-title" }, h("img", { class: "app-logo sprite sprite-rim", src: LOGO, alt: "", width: 48, height: 48 }), "Nook"),
      h("nav", { class: "tabs" }, tab("projects", "Projects"), tab("today", "Today", count)),
    ),
    h(
      "div",
      { class: "header-actions" },
      ...right,
      h(
        "button",
        {
          class: active === "settings" ? "icon-btn settings-btn active" : "icon-btn settings-btn",
          "aria-label": "Settings",
          "aria-current": active === "settings" ? "page" : null,
          title: "Settings",
          onclick: () => go({ name: "settings" }),
        },
        icon("gear"),
      ),
    ),
  );
}
