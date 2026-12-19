/** Small display helpers shared by the screens. Pure, so they are tested without a browser. */

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** 12345 -> "12,345" (always en-US grouping so screenshots and tests do not depend on locale). */
export function formatCount(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Whole percent of the goal reached, uncapped; null without a positive goal. */
export function goalPercent(steps: number, goal: number | null): number | null {
  return goal !== null && goal > 0 ? Math.floor((steps * 100) / goal) : null;
}

/** Progress bar fraction 0..1. */
export function progressFraction(steps: number, goal: number): number {
  return goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0;
}

/** Local calendar date as yyyy-MM-dd. */
export function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 850 -> "850 m", 1234 -> "1.23 km". */
export function formatDistance(meters: number): string {
  const m = Number.isFinite(meters) && meters > 0 ? meters : 0;
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`;
}

/** 65000 -> "1:05", 3_725_000 -> "1:02:05". */
export function formatDuration(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}

/** "19 Dec 2026, 06:05" in the device's local time. */
export function formatStart(startedAtMs: number): string {
  const d = new Date(startedAtMs);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "+12%", "-8%", "0%": rounds first so a tiny drop never prints as "-0%". */
export function percentLabel(value: number): string {
  const r = Math.round(value);
  return r > 0 ? `+${r}%` : `${r === 0 ? 0 : r}%`;
}
