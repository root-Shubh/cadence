/** First-run onboarding (STEPW-79): shown once, never to someone who already has data. */
import { HistoryStore } from "../data/history.ts";
import { ProfileStore } from "../data/profiles.ts";
import type { KeyValueStorage } from "../data/storage.ts";

export const ONBOARDED_KEY = "cadence.onboarded";

/** Daily goals offered as one-tap choices. */
export const GOAL_CHOICES: readonly number[] = [6000, 8000, 10000];

/** True once the flow was finished or skipped, or when a profile or step history already exists. */
export function isOnboarded(storage: KeyValueStorage): boolean {
  if (storage.get(ONBOARDED_KEY) === "1") return true;
  return new ProfileStore(storage).load() !== null || new HistoryStore(storage).list().length > 0;
}

export function markOnboarded(storage: KeyValueStorage): void {
  storage.set(ONBOARDED_KEY, "1");
}
