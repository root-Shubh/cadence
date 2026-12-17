/**
 * Port of app/src/main/java/com/cadence/domain/Trend.kt (STEPW-70). Dates are ISO strings
 * (yyyy-MM-dd) and are stepped in UTC, so the result never depends on the device time zone.
 */

/** One stored day of history. `dateIso` is ISO-8601 (yyyy-MM-dd). */
export interface DailyRecord {
  readonly dateIso: string;
  readonly steps: number;
  readonly totalKcal: number;
}

/** One day in a trend window. Missing days carry zeros and `missing` = true. */
export interface DayPoint {
  readonly dateIso: string;
  readonly steps: number;
  readonly totalKcal: number;
  readonly missing: boolean;
}

/**
 * Summary of a trend window ending at `endDateIso`. Averages cover only days that have
 * data and are null when none do. `percentChangeSteps` compares with the previous window
 * of the same length and is null when that window has no data or averages zero.
 */
export interface TrendSummary {
  readonly windowDays: number;
  readonly endDateIso: string;
  readonly series: readonly DayPoint[];
  readonly avgSteps: number | null;
  readonly avgKcal: number | null;
  readonly totalSteps: number;
  readonly percentChangeSteps: number | null;
}

const DAY_MS = 86_400_000;

function parseDate(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`not an ISO date: ${iso}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function windowRecords(
  byDate: ReadonlyMap<string, DailyRecord>,
  startMs: number,
  endMs: number,
): DailyRecord[] {
  const found: DailyRecord[] = [];
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const record = byDate.get(formatDate(ms));
    if (record) found.push(record);
  }
  return found;
}

/**
 * Builds a trend for a window of `windowDays` days ending on `endDateIso` (inclusive).
 * If history holds several records for one date, the last one wins. Empty history is valid
 * and yields a fully missing series.
 */
export function computeTrend(
  history: readonly DailyRecord[],
  endDateIso: string,
  windowDays: number,
): TrendSummary {
  if (!(windowDays > 0)) throw new RangeError(`windowDays must be > 0, was ${windowDays}`);

  const byDate = new Map<string, DailyRecord>();
  for (const record of history) byDate.set(formatDate(parseDate(record.dateIso)), record);

  const endMs = parseDate(endDateIso);
  const currentStart = endMs - (windowDays - 1) * DAY_MS;
  const current = windowRecords(byDate, currentStart, endMs);
  const previousEnd = currentStart - DAY_MS;
  const previousStart = previousEnd - (windowDays - 1) * DAY_MS;
  const previous = windowRecords(byDate, previousStart, previousEnd);

  const series: DayPoint[] = [];
  for (let offset = 0; offset < windowDays; offset++) {
    const dateIso = formatDate(currentStart + offset * DAY_MS);
    const record = byDate.get(dateIso);
    series.push(
      record
        ? { dateIso, steps: record.steps, totalKcal: record.totalKcal, missing: false }
        : { dateIso, steps: 0, totalKcal: 0, missing: true },
    );
  }

  const avgSteps = average(current.map((record) => record.steps));
  const avgKcal = average(current.map((record) => record.totalKcal));
  const previousAvgSteps = average(previous.map((record) => record.steps));
  const percentChangeSteps =
    avgSteps !== null && previousAvgSteps !== null && previousAvgSteps !== 0
      ? ((avgSteps - previousAvgSteps) / previousAvgSteps) * 100
      : null;

  return {
    windowDays,
    endDateIso: formatDate(endMs),
    series,
    avgSteps,
    avgKcal,
    totalSteps: current.reduce((sum, record) => sum + record.steps, 0),
    percentChangeSteps,
  };
}
