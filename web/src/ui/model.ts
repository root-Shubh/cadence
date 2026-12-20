/** Turns stored data into exactly what the screens show. No DOM here, so it is unit tested. */
import { computeDay, type DayMetrics, type Sex } from "../domain/metrics.ts";
import { computeTrend, type TrendSummary } from "../domain/trend.ts";
import { GoalsStore, type Goals } from "../data/goalsStore.ts";
import { HistoryStore } from "../data/history.ts";
import { ProfileStore, type ProfileState } from "../data/profiles.ts";
import { validateProfile } from "../data/validation.ts";
import type { KeyValueStorage } from "../data/storage.ts";
import { RouteStore, type SavedRoute } from "../data/routes.ts";
import { SlotStore, type SlotDays } from "../data/slots.ts";
import type { StepCounterPlugin, StepPermission } from "../platform/stepCounter.ts";
import { collectDebugInfo, type DebugInfo } from "./debug.ts";

export type Tab = "today" | "trend" | "pattern" | "route" | "profile";

export interface Model {
  readonly todayIso: string;
  readonly stepsToday: number;
  readonly counting: { available: boolean; permission: StepPermission };
  readonly profiles: ProfileState[];
  readonly active: ProfileState | null;
  /** True when the active profile has valid measurements, so calories can be shown. */
  readonly caloriesKnown: boolean;
  readonly day: DayMetrics | null;
  readonly goals: Goals;
  readonly trend7: TrendSummary;
  readonly trend30: TrendSummary;
  readonly hasHistory: boolean;
  readonly routes: SavedRoute[];
  readonly debug: DebugInfo;
  readonly slotDays: SlotDays;
  /** Whether the background service is on; null where the platform counts by itself. */
  readonly backgroundCounting: boolean | null;
}

const SEX: Record<string, Sex> = { MALE: "male", FEMALE: "female", OTHER: "other" };

/** The active profile as the domain's Profile, or null when it is missing or incomplete. */
export function toDomainProfile(p: ProfileState | null) {
  if (p === null) return null;
  const errors = validateProfile({
    heightCm: p.heightCm, weightKg: p.weightKg, age: p.age, sex: p.sex, strideOverrideCm: p.strideOverrideCm,
  });
  const sex = SEX[p.sex];
  if (errors.length > 0 || sex === undefined) return null;
  return { heightCm: p.heightCm, weightKg: p.weightKg, age: p.age, sex, strideOverrideCm: p.strideOverrideCm };
}

export async function loadModel(
  storage: KeyValueStorage,
  stepCounter: StepCounterPlugin,
  todayIso: string,
): Promise<Model> {
  const profileStore = new ProfileStore(storage);
  const history = new HistoryStore(storage);
  const available = (await stepCounter.isAvailable()).available;
  const permission = (await stepCounter.checkPermission()).status;
  // A device that can count is the source of truth for today; otherwise use what is saved.
  const saved = history.list();
  const reading = available ? await stepCounter.readToday() : null;
  const live = reading ? reading.stepsToday : null;
  const stepsToday = live ?? saved.find((d) => d.dateIso === todayIso)?.steps ?? 0;
  const merged = [...saved.filter((d) => d.dateIso !== todayIso), { dateIso: todayIso, steps: stepsToday }];

  const active = profileStore.load();
  const profile = toDomainProfile(active);
  const records = merged
    .filter((d) => d.steps > 0 || d.dateIso !== todayIso)
    .map((d) => ({ dateIso: d.dateIso, steps: d.steps, totalKcal: profile ? computeDay(profile, d.steps).totalKcal : 0 }));
  return {
    todayIso,
    stepsToday,
    counting: { available, permission },
    profiles: profileStore.listProfiles(),
    active,
    caloriesKnown: profile !== null,
    day: profile ? computeDay(profile, stepsToday) : null,
    goals: new GoalsStore(storage).load(),
    trend7: computeTrend(records, todayIso, 7),
    trend30: computeTrend(records, todayIso, 30),
    hasHistory: saved.length > 0,
    routes: new RouteStore(storage).list(),
    slotDays: new SlotStore(storage).all(),
    backgroundCounting: reading?.counting ?? null,
    debug: collectDebugInfo(storage, { available, permission }, reading ? reading.readAtMs : null),
  };
}
