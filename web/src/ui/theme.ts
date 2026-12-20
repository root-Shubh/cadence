/** The colour theme choice (STEPW-79): follow the device, or force dark or light. */
import type { KeyValueStorage } from "../data/storage.ts";

export type ThemePref = "system" | "dark" | "light";
export const THEME_KEY = "cadence.theme";
export const THEME_CHOICES: readonly { id: ThemePref; label: string }[] = [
  { id: "system", label: "Device" },
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
];

/** Anything but the three known values means "follow the device". */
export function parseTheme(value: string | null): ThemePref {
  return value === "dark" || value === "light" ? value : "system";
}

export const loadTheme = (storage: KeyValueStorage): ThemePref => parseTheme(storage.get(THEME_KEY));

export function saveTheme(storage: KeyValueStorage, pref: ThemePref): void {
  if (pref === "system") storage.remove(THEME_KEY);
  else storage.set(THEME_KEY, pref);
}

/** tokens.css reads `data-theme`: absent means follow `prefers-color-scheme`. */
export function applyTheme(root: { dataset: Record<string, string | undefined> }, pref: ThemePref): void {
  if (pref === "system") delete root.dataset["theme"];
  else root.dataset["theme"] = pref;
}
