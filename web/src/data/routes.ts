/** Saved routes, and GPX export (the file format other apps read). */
import type { KeyValueStorage } from "./storage.ts";
import type { RoutePoint } from "../platform/routeRecorder.ts";

export interface SavedRoute {
  readonly id: string;
  /** Milliseconds since 1970 when recording started. */
  readonly startedAtMs: number;
  readonly distanceM: number;
  readonly durationMs: number;
  readonly points: readonly RoutePoint[];
}

const KEY = "cadence.routes";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function asPoint(v: unknown): RoutePoint | null {
  if (typeof v !== "object" || v === null) return null;
  const p = v as Record<string, unknown>;
  return num(p["lat"]) && Math.abs(p["lat"]) <= 90 && num(p["lon"]) && Math.abs(p["lon"]) <= 180 && num(p["t"])
    ? { lat: p["lat"], lon: p["lon"], t: p["t"] }
    : null;
}

function asRoute(v: unknown): SavedRoute | null {
  if (typeof v !== "object" || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r["id"] !== "string" || r["id"] === "" || !num(r["startedAtMs"])) return null;
  if (!num(r["distanceM"]) || r["distanceM"] < 0 || !num(r["durationMs"]) || r["durationMs"] < 0) return null;
  if (!Array.isArray(r["points"])) return null;
  const points = r["points"].map(asPoint);
  if (points.some((p) => p === null)) return null;
  return { id: r["id"], startedAtMs: r["startedAtMs"], distanceM: r["distanceM"], durationMs: r["durationMs"], points: points as RoutePoint[] };
}

/** Never throws; bad routes are dropped, newest first. */
export function decodeRoutes(raw: string | null): SavedRoute[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: SavedRoute[] = [];
    for (const item of parsed) {
      const r = asRoute(item);
      if (r && !seen.has(r.id)) {
        seen.add(r.id);
        out.push(r);
      }
    }
    return out.sort((a, b) => b.startedAtMs - a.startedAtMs);
  } catch {
    return [];
  }
}

export class RouteStore {
  private readonly storage: KeyValueStorage;
  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }
  list(): SavedRoute[] {
    return decodeRoutes(this.storage.get(KEY));
  }
  /** Saves a route. A route with fewer than 2 points is not a route and is refused. */
  save(route: SavedRoute): void {
    if (route.points.length < 2) throw new Error("A route needs at least two points.");
    this.storage.set(KEY, JSON.stringify([route, ...this.list().filter((r) => r.id !== route.id)]));
  }
  delete(id: string): void {
    this.storage.set(KEY, JSON.stringify(this.list().filter((r) => r.id !== id)));
  }
  clear(): void {
    this.storage.remove(KEY);
  }
}

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

/** GPX 1.1 with one track and one segment. */
export function buildGpx(route: SavedRoute, name: string): string {
  const pts = route.points
    .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><time>${new Date(p.t).toISOString()}</time></trkpt>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Cadence" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${xml(name)}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}
