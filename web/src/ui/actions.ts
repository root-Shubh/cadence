/** What the buttons do. Each takes storage and plain values, so it is tested without a browser. */
import { buildDailyCsv, csvFileName, mergeImported, parseDailyCsv, type CsvDailyRow, type CsvImportResult } from "../data/csv.ts";
import { GoalsStore, parseGoalInput } from "../data/goalsStore.ts";
import { HistoryStore } from "../data/history.ts";
import { SlotStore } from "../data/slots.ts";
import { ProfileStore } from "../data/profiles.ts";
import type { KeyValueStorage } from "../data/storage.ts";
import { validateProfile } from "../data/validation.ts";
import { computeDay } from "../domain/metrics.ts";
import { toDomainProfile } from "./model.ts";

/** Blank is null; text that is not a plain decimal number is NaN (and so fails validation). */
export function parseNumberField(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

export interface ProfileFields { height: string; weight: string; age: string; sex: string; stride: string }

/** Saves the measurements over the active profile. Returns the problems, empty when saved. */
export function saveProfile(storage: KeyValueStorage, f: ProfileFields): string[] {
  const heightCm = parseNumberField(f.height);
  const weightKg = parseNumberField(f.weight);
  const age = parseNumberField(f.age);
  const strideOverrideCm = parseNumberField(f.stride);
  const sex = f.sex === "" ? null : f.sex;
  const errors = validateProfile({ heightCm, weightKg, age, sex, strideOverrideCm });
  if (errors.length > 0) return errors;
  new ProfileStore(storage).save({ heightCm: heightCm!, weightKg: weightKg!, age: age!, sex: sex!, strideOverrideCm });
  return [];
}

export interface GoalFields { daily: string; weekly: string; monthly: string }

export function saveGoals(storage: KeyValueStorage, f: GoalFields): string[] {
  const out: Record<keyof GoalFields, number | null> = { daily: null, weekly: null, monthly: null };
  const errors: string[] = [];
  for (const key of ["daily", "weekly", "monthly"] as const) {
    const r = parseGoalInput(f[key]);
    if (r.kind === "invalid") errors.push(`${key[0]!.toUpperCase()}${key.slice(1)} goal must be a whole number from 1 to 1,000,000, or blank.`);
    else out[key] = r.kind === "valid" ? r.value : null;
  }
  if (errors.length > 0) return errors;
  new GoalsStore(storage).save({ dailySteps: out.daily, weeklySteps: out.weekly, monthlySteps: out.monthly });
  return [];
}

function rowsFor(storage: KeyValueStorage): CsvDailyRow[] {
  const profile = toDomainProfile(new ProfileStore(storage).load());
  return new HistoryStore(storage).list().map((d) => {
    const m = profile ? computeDay(profile, d.steps) : null;
    return { dateIso: d.dateIso, steps: d.steps, distanceM: m?.distanceM ?? 0, bmrKcal: m?.bmrKcal ?? 0, rmrKcal: m?.rmrKcal ?? 0, activeKcal: m?.activeKcal ?? 0, totalKcal: m?.totalKcal ?? 0 };
  });
}

export function exportCsv(storage: KeyValueStorage, todayIso: string): { name: string; text: string } {
  return { name: csvFileName(todayIso), text: buildDailyCsv(rowsFor(storage)) };
}

/** Merges imported days into history (imported days win). Nothing changes if the header is wrong. */
export function importCsv(storage: KeyValueStorage, text: string): CsvImportResult {
  const result = parseDailyCsv(text);
  if (result.rows.length > 0) {
    const history = new HistoryStore(storage);
    const merged = mergeImported(
      history.list().map((d) => ({ dateIso: d.dateIso, steps: d.steps, distanceM: 0, bmrKcal: 0, rmrKcal: 0, activeKcal: 0, totalKcal: 0 })),
      result.rows,
    );
    history.replaceAll(merged.map((r) => ({ dateIso: r.dateIso, steps: r.steps })));
  }
  return result;
}

/** 30 days of made-up steps ending yesterday, so the Trend screen has something to show. */
export function loadSampleData(storage: KeyValueStorage, todayIso: string): void {
  const [y, m, d] = todayIso.split("-").map(Number) as [number, number, number];
  const history = new HistoryStore(storage);
  const days: { dateIso: string; steps: number }[] = [];
  for (let back = 1; back <= 30; back++) {
    const dt = new Date(Date.UTC(y, m - 1, d - back));
    const dateIso = dt.toISOString().slice(0, 10);
    // A repeatable wave: 4,000 to 12,000 steps.
    days.push({ dateIso, steps: Math.round(8000 + 4000 * Math.sin(back * 0.9)) });
  }
  history.replaceAll([...history.list().filter((x) => !days.some((s) => s.dateIso === x.dateIso)), ...days]);
  const slots = new SlotStore(storage);
  for (const day of days.slice(0, 6)) {
    // A morning walk, lunch and an evening walk that add up to roughly the day.
    const part = (from: number, count: number, share: number) =>
      Array.from({ length: count }, (_, i) => [from + i, Math.max(1, Math.round((day.steps * share) / count))] as [number, number]);
    slots.set(day.dateIso, [...part(96, 8, 0.35), ...part(150, 5, 0.2), ...part(222, 9, 0.45)]);
  }
}
