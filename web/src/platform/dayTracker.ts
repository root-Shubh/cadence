/**
 * Turns the raw readings of a phone's step sensor into "steps today" (STEPW-73).
 *
 * Android's hardware counter only says how many steps were taken since the phone booted, so
 * today's count is the growth of that number since we first saw it today. iOS can answer
 * "steps since midnight" directly and does not need this.
 *
 * Known limit: steps taken before the first reading of a day are not known, and the steps taken
 * between the last reading of one day and the first of the next are credited to the earlier day
 * (it is not possible to tell which side of midnight they fell on).
 */

export interface TrackerState {
  readonly dateIso: string;
  /** Steps counted so far on `dateIso`. */
  readonly steps: number;
  /** Sensor value at the last reading. */
  readonly lastValue: number;
  /** Estimated boot time (ms since 1970) at the last reading; changes after a reboot. */
  readonly bootTimeMs: number;
}

export interface TrackerResult {
  readonly state: TrackerState;
  /** Today's count. */
  readonly stepsToday: number;
  /** A day that has just ended, to be saved to history. Null when no day rolled over. */
  readonly finishedDay: { dateIso: string; steps: number } | null;
}

/** Boot time is estimated from two clocks, so it wobbles by milliseconds; a reboot moves it by far more. */
export const BOOT_TOLERANCE_MS = 60_000;

/**
 * Applies one sensor reading.
 * @param previous the saved state, or null on the very first reading.
 */
export function applyReading(
  previous: TrackerState | null,
  reading: { value: number; bootTimeMs: number },
  todayIso: string,
): TrackerResult {
  const { value, bootTimeMs } = reading;
  if (!Number.isFinite(value) || value < 0) {
    // A bad reading must never change the count.
    if (previous === null) return { state: { dateIso: todayIso, steps: 0, lastValue: 0, bootTimeMs }, stepsToday: 0, finishedDay: null };
    return { state: previous, stepsToday: previous.dateIso === todayIso ? previous.steps : 0, finishedDay: null };
  }
  if (previous === null) {
    return { state: { dateIso: todayIso, steps: 0, lastValue: value, bootTimeMs }, stepsToday: 0, finishedDay: null };
  }
  const rebooted = Math.abs(bootTimeMs - previous.bootTimeMs) > BOOT_TOLERANCE_MS;
  // After a reboot, or when the value shrinks, the sensor restarted from zero, so all of `value` is new.
  const restarted = rebooted || value < previous.lastValue;
  const delta = restarted ? value : value - previous.lastValue;

  if (previous.dateIso === todayIso) {
    const steps = previous.steps + delta;
    return { state: { dateIso: todayIso, steps, lastValue: value, bootTimeMs }, stepsToday: steps, finishedDay: null };
  }
  if (previous.dateIso > todayIso) {
    // The clock went backwards; keep counting on the saved day instead of losing it.
    const steps = previous.steps + delta;
    return { state: { ...previous, steps, lastValue: value, bootTimeMs }, stepsToday: 0, finishedDay: null };
  }
  return {
    state: { dateIso: todayIso, steps: 0, lastValue: value, bootTimeMs },
    stepsToday: 0,
    finishedDay: { dateIso: previous.dateIso, steps: previous.steps + delta },
  };
}

/** Reads a saved tracker state. Anything unreadable gives null (start fresh). */
export function decodeTracker(raw: string | null): TrackerState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const ok =
      typeof v["dateIso"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v["dateIso"]) &&
      Number.isInteger(v["steps"]) && (v["steps"] as number) >= 0 &&
      typeof v["lastValue"] === "number" && Number.isFinite(v["lastValue"]) && v["lastValue"] >= 0 &&
      typeof v["bootTimeMs"] === "number" && Number.isFinite(v["bootTimeMs"]);
    return ok ? (v as unknown as TrackerState) : null;
  } catch {
    return null;
  }
}
