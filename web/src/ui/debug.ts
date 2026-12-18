/** Facts for the Debug panel on the Profile screen (STEPW-74): what the app knows about itself. */
import { decodeTracker, type TrackerState } from "../platform/dayTracker.ts";
import type { StepPermission } from "../platform/stepCounter.ts";
import { decodeHistory } from "../data/history.ts";
import { decodeProfiles } from "../data/profiles.ts";
import { decodeRoutes } from "../data/routes.ts";
import type { KeyValueStorage } from "../data/storage.ts";

export interface DebugInfo {
  readonly counter: { available: boolean; permission: StepPermission };
  /** Milliseconds since 1970 of the last native reading, or null if none this session. */
  readonly lastReadAtMs: number | null;
  readonly tracker: TrackerState | null;
  readonly counts: { profiles: number; historyDays: number; routes: number };
  /** Characters stored per key; keys with nothing stored are left out. */
  readonly storageChars: Readonly<Record<string, number>>;
}

const KEYS = [
  "cadence.profiles", "cadence.activeProfileId", "cadence.goal.daily", "cadence.goal.weekly",
  "cadence.goal.monthly", "cadence.history", "cadence.routes", "cadence.stepTracker",
] as const;

export function collectDebugInfo(
  storage: KeyValueStorage,
  counter: DebugInfo["counter"],
  lastReadAtMs: number | null,
): DebugInfo {
  const storageChars: Record<string, number> = {};
  for (const k of KEYS) {
    const v = storage.get(k);
    if (v !== null) storageChars[k] = v.length;
  }
  return {
    counter,
    lastReadAtMs,
    tracker: decodeTracker(storage.get("cadence.stepTracker")),
    counts: {
      profiles: decodeProfiles(storage.get("cadence.profiles")).length,
      historyDays: decodeHistory(storage.get("cadence.history")).length,
      routes: decodeRoutes(storage.get("cadence.routes")).length,
    },
    storageChars,
  };
}
