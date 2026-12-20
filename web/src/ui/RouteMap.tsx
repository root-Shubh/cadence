/** The shape of a route with a scale bar. There are no map tiles: Cadence has no network access. */
import { projectRoute } from "../domain/project.ts";

const W = 320;
const H = 200;

export function RouteMap({ points, label }: { points: readonly { lat: number; lon: number }[]; label: string }) {
  const drawing = projectRoute(points, W, H, 16);
  if (!drawing) return null;
  const { points: xy, scale } = drawing;
  const start = xy[0]!;
  const end = xy[xy.length - 1]!;
  const metres = scale.metres >= 1000 ? `${scale.metres / 1000} km` : `${scale.metres} m`;
  return (
    <svg className="route-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <polyline className="route-line" points={xy.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} />
      <circle className="route-start" cx={start.x} cy={start.y} r="5" />
      <circle className="route-end" cx={end.x} cy={end.y} r="5" />
      <line className="scale-line" x1="12" x2={12 + scale.length} y1={H - 10} y2={H - 10} />
      <text className="tick" x="12" y={H - 15}>
        {metres}
      </text>
    </svg>
  );
}
