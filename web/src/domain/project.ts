/** Flat drawing of a route: equirectangular around its middle, which is exact enough for a walk. */
import { distanceM } from "../platform/routeRecorder.ts";

export interface Drawing {
  readonly points: { x: number; y: number }[];
  /** A round distance and how long it is on the drawing. */
  readonly scale: { metres: number; length: number };
}

const NICE = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000];

export function projectRoute(route: readonly { lat: number; lon: number }[], width: number, height: number, pad: number): Drawing | null {
  if (route.length < 2) return null;
  const lats = route.map((p) => p.lat);
  const lons = route.map((p) => p.lon);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLon, maxLon] = [Math.min(...lons), Math.max(...lons)];
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = (maxLon - minLon) * k;
  const spanY = maxLat - minLat;
  if (spanX === 0 && spanY === 0) return null;
  const fit = Math.min((width - 2 * pad) / (spanX || 1e-12), (height - 2 * pad) / (spanY || 1e-12));
  const left = (width - spanX * fit) / 2;
  const top = (height - spanY * fit) / 2;
  const points = route.map((p) => ({ x: left + (p.lon - minLon) * k * fit, y: top + (maxLat - p.lat) * fit }));
  // Drawing units per metre, measured along a meridian.
  const perMetre = fit / distanceM({ lat: minLat, lon: minLon }, { lat: minLat + 1, lon: minLon });
  const metres = [...NICE].reverse().find((m) => m * perMetre <= width / 3) ?? NICE[0]!;
  return { points, scale: { metres, length: metres * perMetre } };
}
