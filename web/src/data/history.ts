/** Saved step history: one record per day, keyed by yyyy-MM-dd. Metrics are computed on read. */
import { isIsoDate } from "./csv.ts";
import type { KeyValueStorage } from "./storage.ts";

export interface StepDay {
  readonly dateIso: string;
  readonly steps: number;
}

const KEY = "cadence.history";

/** Decodes stored history. Corrupt input gives an empty list; bad entries are dropped. */
export function decodeHistory(raw: string | null): StepDay[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out = new Map<string, StepDay>();
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      const { dateIso, steps } = item as Record<string, unknown>;
      if (typeof dateIso !== "string" || !isIsoDate(dateIso)) continue;
      if (typeof steps !== "number" || !Number.isInteger(steps) || steps < 0) continue;
      out.set(dateIso, { dateIso, steps });
    }
    return [...out.values()].sort((a, b) => (a.dateIso < b.dateIso ? -1 : 1));
  } catch {
    return [];
  }
}

export class HistoryStore {
  private readonly storage: KeyValueStorage;
  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }
  list(): StepDay[] {
    return decodeHistory(this.storage.get(KEY));
  }
  /** Sets the count for one day, replacing any earlier value for that date. */
  setSteps(dateIso: string, steps: number): void {
    if (!isIsoDate(dateIso)) throw new RangeError(`Invalid date: ${dateIso}`);
    if (!Number.isInteger(steps) || steps < 0) throw new RangeError(`steps must be a whole number >= 0, was ${steps}`);
    this.replaceAll([...this.list().filter((d) => d.dateIso !== dateIso), { dateIso, steps }]);
  }
  replaceAll(days: readonly StepDay[]): void {
    this.storage.set(KEY, JSON.stringify(decodeHistory(JSON.stringify(days))));
  }
  clear(): void {
    this.storage.remove(KEY);
  }
}
