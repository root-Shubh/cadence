/** Port of GoalsStore.kt: goal text parsing and persistence. Absent keys mean no goal. */
import type { KeyValueStorage } from "./storage.ts";

export interface Goals {
  readonly dailySteps: number | null;
  readonly weeklySteps: number | null;
  readonly monthlySteps: number | null;
}

export const NO_GOALS: Goals = { dailySteps: null, weeklySteps: null, monthlySteps: null };

export type GoalInput = { kind: "empty" } | { kind: "invalid" } | { kind: "valid"; value: number };

const MAX_GOAL = 1_000_000;

/**
 * Parses a goal typed by the user. Blank means no goal. Digits may have thousands separators
 * (commas or spaces) between groups of three. Zero, negatives, decimals, other text and values
 * above 1,000,000 are invalid.
 */
export function parseGoalInput(text: string): GoalInput {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "empty" };
  if (!/^\d+$/.test(trimmed) && !/^\d{1,3}([, ]\d{3})+$/.test(trimmed)) return { kind: "invalid" };
  const value = Number(trimmed.replace(/[, ]/g, ""));
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_GOAL) return { kind: "invalid" };
  return { kind: "valid", value };
}

const KEYS = { dailySteps: "cadence.goal.daily", weeklySteps: "cadence.goal.weekly", monthlySteps: "cadence.goal.monthly" } as const;

export class GoalsStore {
  private readonly storage: KeyValueStorage;
  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  /** Never throws; unreadable or invalid values load as unset. */
  load(): Goals {
    const read = (key: string): number | null => {
      const raw = this.storage.get(key);
      if (raw === null || !/^\d+$/.test(raw)) return null;
      const value = Number(raw);
      return value > 0 && value <= MAX_GOAL ? value : null;
    };
    return {
      dailySteps: read(KEYS.dailySteps),
      weeklySteps: read(KEYS.weeklySteps),
      monthlySteps: read(KEYS.monthlySteps),
    };
  }

  /** Saves `goals`; unset periods are removed. */
  save(goals: Goals): void {
    for (const field of Object.keys(KEYS) as (keyof typeof KEYS)[]) {
      const value = goals[field];
      if (value !== null) this.storage.set(KEYS[field], String(value));
      else this.storage.remove(KEYS[field]);
    }
  }
}
