/**
 * Connects the phone's native step sensor to the StepCounterPlugin contract (STEPW-73).
 * Android and iOS each ship a small native plugin named "StepCounter" that only reports raw
 * sensor facts (see web/native/). Everything with a rule in it lives here, where it is tested.
 */
import { HistoryStore } from "../data/history.ts";
import type { KeyValueStorage } from "../data/storage.ts";
import { applyReading, decodeTracker } from "./dayTracker.ts";
import type { StepCounterPlugin, StepPermission } from "./stepCounter.ts";
import { createUnsupportedStepCounter } from "./stepCounter.ts";

/** What the native plugin reports. */
export type RawReading =
  /** iOS: CoreMotion answers "steps since local midnight" itself. */
  | { mode: "sinceMidnight"; steps: number }
  /** Android: the hardware counter, cumulative since boot, plus an estimate of when the phone booted. */
  | { mode: "sinceBoot"; value: number; bootTimeMs: number };

export interface NativeStepSource {
  isAvailable(): Promise<{ available: boolean }>;
  checkPermission(): Promise<{ status: StepPermission }>;
  requestPermission(): Promise<{ status: StepPermission }>;
  start(): Promise<void>;
  stop(): Promise<void>;
  readRaw(): Promise<RawReading>;
}

const TRACKER_KEY = "cadence.stepTracker";

export function createNativeStepCounter(
  source: NativeStepSource,
  storage: KeyValueStorage,
  todayIso: () => string,
  now: () => number = Date.now,
): StepCounterPlugin {
  const history = new HistoryStore(storage);
  return {
    isAvailable: () => source.isAvailable(),
    checkPermission: () => source.checkPermission(),
    requestPermission: () => source.requestPermission(),
    start: () => source.start(),
    stop: () => source.stop(),
    async readToday() {
      const today = todayIso();
      // Without permission the sensor has nothing to say; show what was last saved for today.
      const savedToday = () => history.list().find((d) => d.dateIso === today)?.steps ?? 0;
      let raw: RawReading;
      try {
        if ((await source.checkPermission()).status !== "granted") return { stepsToday: savedToday(), readAtMs: now() };
        raw = await source.readRaw();
      } catch {
        return { stepsToday: savedToday(), readAtMs: now() };
      }
      if (raw.mode === "sinceMidnight") {
        const steps = Number.isInteger(raw.steps) && raw.steps >= 0 ? raw.steps : savedToday();
        if (steps > 0 || savedToday() === 0) history.setSteps(today, steps);
        return { stepsToday: steps, readAtMs: now() };
      }
      const result = applyReading(decodeTracker(storage.get(TRACKER_KEY)), raw, today);
      storage.set(TRACKER_KEY, JSON.stringify(result.state));
      if (result.finishedDay) history.setSteps(result.finishedDay.dateIso, result.finishedDay.steps);
      // Never replace a saved count with a smaller one for the same day (a clock that went backwards reads 0).
      if (result.stepsToday > 0 || savedToday() === 0) history.setSteps(today, result.stepsToday);
      return { stepsToday: result.stepsToday, readAtMs: now() };
    },
  };
}

/** The shape of the `window.Capacitor` object that Capacitor injects into the app's web view. */
export interface CapacitorLike {
  isNativePlatform?: () => boolean;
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
