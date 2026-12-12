import { invoke } from "@tauri-apps/api/core";

/** Why the global shortcut could not be registered, if it failed. */
export const shortcutState: { error: string | null } = { error: null };

/** Registers the quick capture shortcut. Resolves false (and records why) if it failed. */
export async function registerShortcut(shortcut: string): Promise<boolean> {
  try {
    await invoke("set_shortcut", { shortcut });
    shortcutState.error = null;
    return true;
  } catch (e) {
    shortcutState.error = String(e);
    return false;
  }
}

export function clearShortcut(): Promise<void> {
  return invoke("clear_shortcut");
}
