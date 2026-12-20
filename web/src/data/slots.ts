/** Steps by five-minute slot for each day, used by the Pattern screen. */
import { isIsoDate } from "./csv.ts";
import type { KeyValueStorage } from "./storage.ts";
import type { Slots } from "../platform/stepCounter.ts";

export const SLOTS_PER_DAY = 288;
const KEY = "cadence.slots";
const KEEP_DAYS = 62;

export type SlotDays = Record<string, Slots>;

export function decodeSlots(raw: string | null): SlotDays {
  const out: SlotDays = {};
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const [date, list] of Object.entries(parsed ?? {})) {
      if (!isIsoDate(date) || !Array.isArray(list)) continue;
      const good = list.filter(
        (p): p is [number, number] =>
          Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < SLOTS_PER_DAY && Number.isInteger(p[1]) && p[1] > 0,
      );
      if (good.length) out[date] = good;
    }
  } catch {
    return {};
  }
  return out;
}

export class SlotStore {
  private readonly storage: KeyValueStorage;
  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }
  all(): SlotDays {
    return decodeSlots(this.storage.get(KEY));
  }
  /** Replaces one day and drops the oldest days beyond the limit. */
  set(dateIso: string, slots: Slots): void {
    const days = { ...this.all(), [dateIso]: slots };
    const kept = Object.keys(days).sort().slice(-KEEP_DAYS);
    this.storage.set(KEY, JSON.stringify(decodeSlots(JSON.stringify(Object.fromEntries(kept.map((d) => [d, days[d]]))))));
  }
  clear(): void {
    this.storage.remove(KEY);
  }
}
