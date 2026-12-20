/**
 * Route recording rules (STEPW-74): which GPS fixes to keep and how far the route is.
 * Pure code with no location API, so it is tested with made-up fixes. A phone's GPS jitters even
 * when standing still, so a naive sum of distances grows on its own; the filters below stop that.
 */

export interface Fix {
  readonly lat: number;
  readonly lon: number;
  /** Milliseconds since 1970. */
  readonly t: number;
  /** Horizontal accuracy in metres (smaller is better). */
  readonly accuracyM: number;
}

export interface RoutePoint {
  readonly lat: number;
  readonly lon: number;
  readonly t: number;
}

export type Rejection = "bad-fix" | "inaccurate" | "out-of-order" | "too-close" | "too-fast";

export interface RecorderOptions {
  /** Fixes less accurate than this are ignored. */
  readonly maxAccuracyM: number;
  /** A fix closer than this to the last kept point is jitter. */
  readonly minMoveM: number;
  /** Faster than this (m/s) between kept points is a GPS jump, not a person (about 43 km/h). */
  readonly maxSpeedMps: number;
}

export const DEFAULT_OPTIONS: RecorderOptions = { maxAccuracyM: 50, minMoveM: 5, maxSpeedMps: 12 };

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const validFix = (f: Fix) =>
  Number.isFinite(f.lat) && Math.abs(f.lat) <= 90 && Number.isFinite(f.lon) && Math.abs(f.lon) <= 180 &&
  Number.isFinite(f.t) && Number.isFinite(f.accuracyM) && f.accuracyM >= 0;

export class RouteRecorder {
  private readonly options: RecorderOptions;
  private readonly kept: RoutePoint[] = [];
  private total = 0;
  private rejected = 0;
  /** "too-fast" fixes in a row: this many means the anchor is wrong, not the new fixes. */
  private jumps = 0;

  constructor(options: Partial<RecorderOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /** Offers one fix. Returns null when it was kept, otherwise the reason it was dropped. */
  add(fix: Fix): Rejection | null {
    const reason = this.check(fix);
    this.jumps = reason === "too-fast" ? this.jumps + 1 : 0;
    const moved = this.jumps >= 3;
    if (reason !== null && !moved) {
      this.rejected++;
      return reason;
    }
    // A lone first point that everything disagrees with is dropped; otherwise the gap is not counted.
    if (moved && this.kept.length === 1) this.kept.length = 0;
    const last = this.kept.at(-1);
    if (last && !moved) this.total += distanceM(last, fix);
    this.jumps = 0;
    this.kept.push({ lat: fix.lat, lon: fix.lon, t: fix.t });
    return null;
  }

  private check(fix: Fix): Rejection | null {
    if (!validFix(fix)) return "bad-fix";
    if (fix.accuracyM > this.options.maxAccuracyM) return "inaccurate";
    const last = this.kept.at(-1);
    if (!last) return null;
    if (fix.t <= last.t) return "out-of-order";
    const d = distanceM(last, fix);
    if (d < this.options.minMoveM) return "too-close";
    if (d / ((fix.t - last.t) / 1000) > this.options.maxSpeedMps) return "too-fast";
    return null;
  }

  get points(): readonly RoutePoint[] {
    return this.kept;
  }
  get distanceMeters(): number {
    return this.total;
  }
  get rejectedCount(): number {
    return this.rejected;
  }
  /** Time from the first to the last kept point. */
  get durationMs(): number {
    return this.kept.length < 2 ? 0 : this.kept.at(-1)!.t - this.kept[0]!.t;
  }
}
