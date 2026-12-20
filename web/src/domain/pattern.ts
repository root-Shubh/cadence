/** When in the day the steps happened: hourly totals and the walks worth naming. */
import type { Slots } from "../platform/stepCounter.ts";

export const WALK_SLOT_MIN_STEPS = 100;
export const WALK_MIN_STEPS = 200;
const WALK_MAX_GAP_SLOTS = 1;

export function hourTotals(slots: Slots): number[] {
  const out = new Array<number>(24).fill(0);
  for (const [slot, steps] of slots) {
    const hour = Math.floor(slot / 12);
    if (hour >= 0 && hour < 24 && steps > 0) out[hour] = out[hour]! + steps;
  }
  return out;
}

export interface Walk {
  readonly startMinute: number;
  readonly endMinute: number;
  readonly steps: number;
}

/** Runs of busy five-minute slots, allowing one quiet slot inside a walk. */
export function findWalks(slots: Slots): Walk[] {
  const bySlot = new Map(slots);
  const busy = [...bySlot.keys()].filter((s) => bySlot.get(s)! >= WALK_SLOT_MIN_STEPS).sort((a, b) => a - b);
  const walks: Walk[] = [];
  let start = -1;
  let last = -1;
  const close = () => {
    if (start < 0) return;
    let steps = 0;
    for (let s = start; s <= last; s++) steps += bySlot.get(s) ?? 0;
    if (steps >= WALK_MIN_STEPS) walks.push({ startMinute: start * 5, endMinute: (last + 1) * 5, steps });
  };
  for (const slot of busy) {
    if (start >= 0 && slot - last - 1 > WALK_MAX_GAP_SLOTS) {
      close();
      start = -1;
    }
    if (start < 0) start = slot;
    last = slot;
  }
  close();
  return walks;
}

export function clockOf(minuteOfDay: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(minuteOfDay / 60) % 24)}:${pad(minuteOfDay % 60)}`;
}

/** The hour with the most steps over the given days, or null when there are none. */
export function busiestHour(days: readonly number[][]): number | null {
  const sums = new Array<number>(24).fill(0);
  for (const day of days) day.forEach((v, h) => (sums[h] = sums[h]! + v));
  const best = sums.indexOf(Math.max(...sums));
  return sums[best]! > 0 ? best : null;
}

/** 0 for none, else 1..4 by share of the busiest hour shown: one hue, light to strong. */
export function heatLevel(steps: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (steps <= 0 || max <= 0) return 0;
  return Math.min(4, Math.ceil((steps / max) * 4)) as 1 | 2 | 3 | 4;
}
