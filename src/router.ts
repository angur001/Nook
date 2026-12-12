export type Route =
  | { name: "home" }
  | { name: "today" }
  | { name: "project"; id: string }
  | { name: "archive" }
  | { name: "settings" };

let current: Route = { name: "home" };
let renderer: (route: Route) => void = () => {};

export function setRenderer(fn: (route: Route) => void) {
  renderer = fn;
}

export function route(): Route {
  return current;
}

/** Fired on window just before another view replaces the current one. */
export const LEAVE_EVENT = "nook:leave";

export function go(next: Route) {
  window.dispatchEvent(new Event(LEAVE_EVENT));
  current = next;
  renderer(current);
  window.scrollTo(0, 0);
}

/** Re-renders the current view. */
export function refresh() {
  renderer(current);
}
