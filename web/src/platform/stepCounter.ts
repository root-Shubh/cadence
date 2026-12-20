/**
 * The contract every platform's step counter must meet (STEPW-70). Android implements it
 * with the step-counter sensor, iOS with CoreMotion's pedometer, and the web build with
 * the fallback below. Screens and the domain code depend on this file only.
 * No platform imports here, so it runs and is tested anywhere.
 */

export type StepPermission = "granted" | "denied" | "prompt" | "unsupported";

/** Steps in five-minute slots of one day: [slot 0..287, steps]. */
export type Slots = readonly (readonly [number, number])[];

export interface StepReading {
  /** Steps taken since local midnight on the device. */
  readonly stepsToday: number;
  /** Whether background counting is on; absent where the platform counts by itself. */
  readonly counting?: boolean;
  /** Milliseconds since 1970 when the count was read. */
  readonly readAtMs: number;
}

export interface StepCounterPlugin {
  /** True when this device can count steps at all. */
  isAvailable(): Promise<{ available: boolean }>;
  checkPermission(): Promise<{ status: StepPermission }>;
  requestPermission(): Promise<{ status: StepPermission }>;
  /** Starts counting in the background where the platform allows it. */
  start(): Promise<void>;
  stop(): Promise<void>;
  /** The count for today. Resolves to zero steps rather than failing when nothing is known. */
  readToday(): Promise<StepReading>;
}

/**
 * Used on the web and in tests: it reports that counting is unsupported instead of
 * pretending, so the interface can tell the person plainly.
 */
export function createUnsupportedStepCounter(now: () => number = Date.now): StepCounterPlugin {
  return {
    isAvailable: async () => ({ available: false }),
    checkPermission: async () => ({ status: "unsupported" }),
    requestPermission: async () => ({ status: "unsupported" }),
    start: async () => {},
    stop: async () => {},
    readToday: async () => ({ stepsToday: 0, readAtMs: now() }),
  };
}
