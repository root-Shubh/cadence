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
