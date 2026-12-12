// Light or dark, from the user's setting. "system" follows the OS through Tauri, which reads
// the window theme more reliably than prefers-color-scheme does in WebKitGTK on Linux.
// setTheme also makes the native title bar match.
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Theme } from "./model.ts";

const win = getCurrentWindow();
let wanted: Theme = "system";
let listening = false;

function paint(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function isDark(): boolean {
  return document.documentElement.dataset.theme === "dark";
}

export async function applyTheme(theme: Theme): Promise<void> {
  wanted = theme;
  if (theme !== "system") {
    paint(theme === "dark");
    await win.setTheme(theme).catch(() => {});
    return;
  }
  await win.setTheme(null).catch(() => {});
  const os = await win.theme().catch(() => null);
  paint(os ? os === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
  if (!listening) {
    listening = true;
    await win.onThemeChanged(({ payload }) => {
      if (wanted === "system") paint(payload === "dark");
    });
  }
}
