/**
 * What the Home Screen and Lock Screen widgets show (STEPW-74). The web layer works the text out
 * and hands it to the native widget, so Android and iOS always agree and the wording is tested.
 */
import { formatCount, goalPercent } from "./format.ts";

export interface WidgetContent {
  readonly title: string;
  readonly subtitle: string;
  /** 0..1 for the ring; 0 when there is no goal. */
  readonly progress: number;
  readonly steps: number;
  readonly goal: number | null;
}

export function widgetContent(steps: number, dailyGoal: number | null): WidgetContent {
  const safe = Number.isFinite(steps) && steps > 0 ? Math.floor(steps) : 0;
  const pct = goalPercent(safe, dailyGoal);
  return {
    title: `${formatCount(safe)} steps`,
    subtitle: dailyGoal === null ? "Set a daily goal in Cadence" : pct! >= 100 ? `Goal reached (${pct}%)` : `${pct}% of ${formatCount(dailyGoal)}`,
    progress: dailyGoal === null ? 0 : Math.min(1, safe / dailyGoal),
    steps: safe,
    goal: dailyGoal,
  };
}

/** The native widget plugin, as far as the web layer needs it. */
export interface WidgetPlugin {
  update(content: WidgetContent): Promise<void>;
}

/** Sends content to the widget only when it changed, and never lets a widget error break the app. */
export function createWidgetSync(plugin: WidgetPlugin | null): (content: WidgetContent) => Promise<boolean> {
  let last = "";
  return async (content) => {
    if (!plugin) return false;
    const key = JSON.stringify(content);
    if (key === last) return false;
    try {
      await plugin.update(content);
      last = key; // retry next time if the update failed
      return true;
    } catch {
      return false;
    }
  };
}
