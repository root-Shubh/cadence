/** Pure chart maths for the Trend screen (STEPW-79): scales, bar layout, labels. No DOM, so it is unit tested. */
import type { DayPoint } from "../domain/trend.ts";

/** A scale maximum and tick step that are round numbers (1, 2, 2.5 or 5 times a power of ten). */
export function niceScale(maxValue: number, targetTicks = 4): { max: number; step: number } {
  const v = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const rough = v / targetTicks;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const unit = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  return { max: Math.ceil(v / unit) * unit, step: unit };
}

export function tickValues(max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= max + step / 1000; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** 12000 -> "12k", 2500 -> "2.5k", 800 -> "800". Axis labels only; tooltips show full numbers. */
export function compactCount(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(Math.round(n));
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Weekday of an ISO date (yyyy-MM-dd), independent of the device time zone. */
export function weekdayIndex(dateIso: string): number {
  const [y, m, d] = dateIso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const shortDay = (dateIso: string): string => DAY_NAMES[weekdayIndex(dateIso)]!;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "Thu 17 Dec". */
export function longDay(dateIso: string): string {
  const [, m, d] = dateIso.split("-").map(Number) as [number, number, number];
  return `${shortDay(dateIso)} ${d} ${MONTHS[m - 1]}`;
}

/** "17/12" for dense axes. */
export function dayMonth(dateIso: string): string {
  const [, m, d] = dateIso.split("-").map(Number) as [number, number, number];
  return `${d}/${m}`;
}

export interface Bar {
  readonly index: number;
  readonly dateIso: string;
  readonly steps: number;
  readonly missing: boolean;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The wider invisible column used for hover and touch (always at least as wide as the bar). */
  readonly slotX: number;
  readonly slotW: number;
}

export interface Plot {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Lays the days out as bars inside the plot rectangle. `scaleMax` is the value at the top edge. */
export function layoutBars(series: readonly DayPoint[], plot: Plot, scaleMax: number): Bar[] {
  const innerW = Math.max(1, plot.width - plot.left - plot.right);
  const innerH = Math.max(1, plot.height - plot.top - plot.bottom);
  const n = Math.max(1, series.length);
  const slot = innerW / n;
  const barW = Math.max(3, slot * 0.62);
  return series.map((p, i) => {
    const h = p.missing ? 0 : Math.max(p.steps > 0 ? 2 : 0, (p.steps / scaleMax) * innerH);
    const slotX = plot.left + i * slot;
    return {
      index: i,
      dateIso: p.dateIso,
      steps: p.steps,
      missing: p.missing,
      x: slotX + (slot - barW) / 2,
      y: plot.top + innerH - h,
      w: barW,
      h,
      slotX,
      slotW: slot,
    };
  });
}

/** y position of a value on the plot (clamped to the plot). */
export function yOf(value: number, plot: Plot, scaleMax: number): number {
  const innerH = Math.max(1, plot.height - plot.top - plot.bottom);
  return plot.top + innerH - Math.min(1, Math.max(0, value / scaleMax)) * innerH;
}

/** Which bars get an axis label: every one for a week, about five spread evenly for longer windows, always the last. */
export function labelIndexes(count: number): number[] {
  if (count <= 8) return Array.from({ length: count }, (_, i) => i);
  const every = Math.ceil(count / 5);
  const out: number[] = [];
  for (let i = count - 1; i >= 0; i -= every) out.unshift(i);
  return out;
}

/** A bar path with only the top corners rounded, anchored to the baseline. */
export function roundedTopBar(x: number, y: number, w: number, h: number, r = 4): string {
  const rr = Math.min(r, w / 2, h);
  if (h <= 0 || w <= 0) return "";
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export interface WeekdayAverage {
  readonly dayIndex: number;
  readonly label: string;
  readonly avg: number | null;
  readonly days: number;
}

/** Average steps per weekday (Monday first) over the days that have data. */
export function weekdayAverages(series: readonly DayPoint[]): WeekdayAverage[] {
  const sums = new Map<number, { total: number; days: number }>();
  for (const p of series) {
    if (p.missing) continue;
    const idx = weekdayIndex(p.dateIso);
    const s = sums.get(idx) ?? { total: 0, days: 0 };
    s.total += p.steps;
    s.days += 1;
    sums.set(idx, s);
  }
  return [1, 2, 3, 4, 5, 6, 0].map((idx) => {
    const s = sums.get(idx);
    return { dayIndex: idx, label: DAY_NAMES[idx]!, avg: s ? s.total / s.days : null, days: s?.days ?? 0 };
  });
}
