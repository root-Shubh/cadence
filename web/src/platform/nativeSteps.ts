/**
 * Connects the phone's native step sensor to the StepCounterPlugin contract (STEPW-73, STEPW-80).
 * Android counts in a background service and hands over its saved days. iOS answers "steps since
 * midnight" from CoreMotion. Either way the result is merged into the app's own history.
 */
import { HistoryStore } from "../data/history.ts";
import { SlotStore } from "../data/slots.ts";
import type { KeyValueStorage } from "../data/storage.ts";
import type { StepCounterPlugin, StepPermission, Slots } from "./stepCounter.ts";
import { createUnsupportedStepCounter } from "./stepCounter.ts";

export interface NativeDay {
  dateIso: string;
  steps: number;
  slots?: Slots;
}

/** What the native plugin reports. */
export type RawReading =
  | { mode: "sinceMidnight"; steps: number; days?: NativeDay[] }
  | { mode: "service"; counting: boolean; days: NativeDay[] };

export interface NativeStepSource {
  isAvailable(): Promise<{ available: boolean }>;
  checkPermission(): Promise<{ status: StepPermission }>;
  requestPermission(): Promise<{ status: StepPermission }>;
  start(): Promise<void>;
  stop(): Promise<void>;
  readRaw(): Promise<RawReading>;
}

const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

export function createNativeStepCounter(
  source: NativeStepSource,
  storage: KeyValueStorage,
  todayIso: () => string,
  now: () => number = Date.now,
): StepCounterPlugin {
  const history = new HistoryStore(storage);
  const slots = new SlotStore(storage);
  /** Keeps the larger number: an imported or earlier count is never lowered by the sensor. */
  const merge = (days: readonly NativeDay[]) => {
    const saved = new Map(history.list().map((d) => [d.dateIso, d.steps]));
    for (const day of days) {
      if (!whole(day.steps)) continue;
      try {
        if (day.steps > (saved.get(day.dateIso) ?? -1)) history.setSteps(day.dateIso, day.steps);
      } catch {
        continue; // a date the history refuses
      }
      if (day.slots?.length) slots.set(day.dateIso, day.slots);
    }
  };
  return {
    isAvailable: () => source.isAvailable(),
    checkPermission: () => source.checkPermission(),
    requestPermission: () => source.requestPermission(),
    start: () => source.start(),
    stop: () => source.stop(),
    async readToday() {
      const today = todayIso();
      const savedToday = () => history.list().find((d) => d.dateIso === today)?.steps ?? 0;
      let counting: boolean | undefined;
      try {
        // Without permission the sensor has nothing to say; show what was last saved.
        if ((await source.checkPermission()).status === "granted") {
          const raw = await source.readRaw();
          if (raw.mode === "sinceMidnight") {
            merge([...(raw.days ?? []), { dateIso: today, steps: raw.steps }]);
          } else {
            counting = raw.counting;
            merge(raw.days);
          }
        }
      } catch {
        // A failed read shows the saved number.
      }
      return { stepsToday: savedToday(), readAtMs: now(), ...(counting === undefined ? {} : { counting }) };
    },
  };
}

/** The shape of the `window.Capacitor` object that Capacitor injects into the app's web view. */
export interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  registerPlugin?: <T>(name: string) => T;
}

/**
 * The step counter this runtime should use: the native one inside the Android or iOS app,
 * otherwise the honest "unsupported" fallback. Takes the global so it can be tested.
 */
export function selectStepCounter(
  capacitor: CapacitorLike | undefined,
  storage: KeyValueStorage,
  todayIso: () => string,
): StepCounterPlugin {
  if (capacitor?.isNativePlatform?.() === true && capacitor.registerPlugin) {
    return createNativeStepCounter(capacitor.registerPlugin<NativeStepSource>("StepCounter"), storage, todayIso);
  }
  return createUnsupportedStepCounter();
}
