/** Steps-per-day chart (STEPW-79), built to the dataviz rules: thin bars with rounded tops on the baseline,
 * one hue, a labelled goal line, recessive grid, hover/touch/keyboard readout, a table alternative. */
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { DayPoint, TrendSummary } from "../domain/trend.ts";
import { compactCount, dayMonth, labelIndexes, layoutBars, longDay, niceScale, shortDay, tickValues, weekdayAverages, yOf, type Plot } from "./charts.ts";
import { formatCount, goalPercent } from "./format.ts";

/** Width of an element in CSS pixels, kept up to date; `fallback` is used until it is measured (and in tests). */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

const HEIGHT = 220;
const clip = (id: string) => `trend-clip-${id}`;

function readout(p: DayPoint, goal: number | null): string {
  if (p.missing) return `${longDay(p.dateIso)}: no data`;
  const pct = goalPercent(p.steps, goal);
  return `${longDay(p.dateIso)}: ${formatCount(p.steps)} steps${pct !== null ? ` · ${pct}% of the goal` : ""}`;
}

export function TrendChart({ t, goal }: { t: TrendSummary; goal: number | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrap, 340);
  const [selected, setSelected] = useState<number | null>(null);
  const hits = useRef<(SVGRectElement | null)[]>([]);
  const plot: Plot = { width, height: HEIGHT, left: 38, right: 8, top: 16, bottom: 26 };
  const dataMax = Math.max(0, ...t.series.map((p) => p.steps));
  const { max, step } = niceScale(Math.max(dataMax, goal ?? 0));
  const bars = layoutBars(t.series, plot, max);
  const baseline = plot.height - plot.bottom;
  const labelled = new Set(labelIndexes(t.series.length));
  const sel = selected !== null ? t.series[selected] : undefined;
  const focusIndex = selected ?? t.series.length - 1;

  const move = (ev: KeyboardEvent<SVGRectElement>, i: number) => {
    const next = ev.key === "ArrowRight" ? i + 1 : ev.key === "ArrowLeft" ? i - 1 : ev.key === "Home" ? 0 : ev.key === "End" ? t.series.length - 1 : null;
    if (next === null || next < 0 || next >= t.series.length) return;
    ev.preventDefault();
    hits.current[next]?.focus();
  };

  return (
    <div className="chart-wrap" ref={wrap}>
      {goal !== null && goal > 0 ? (
        <p className="chart-key">
          <svg width="22" height="8" aria-hidden="true">
            <line className="goal-line" x1="1" x2="21" y1="4" y2="4" />
          </svg>
          <span>{`Goal ${formatCount(goal)}`}</span>
        </p>
      ) : null}
      <svg width={width} height={HEIGHT} className="chart" role="img" aria-label={`Steps per day, last ${t.windowDays} days`}>
        <defs>
          <clipPath id={clip(String(t.windowDays))}>
            <rect x={plot.left} y={0} width={width - plot.left - plot.right} height={baseline} />
          </clipPath>
        </defs>
        {tickValues(max, step).map((v) => (
          <g key={v}>
            <line className={v === 0 ? "axis" : "gridline"} x1={plot.left} x2={width - plot.right} y1={yOf(v, plot, max)} y2={yOf(v, plot, max)} />
            <text className="tick" x={plot.left - 6} y={yOf(v, plot, max)} textAnchor="end" dominantBaseline="central">
              {compactCount(v)}
            </text>
          </g>
        ))}
        {selected !== null && bars[selected] ? <rect className="band" x={bars[selected]!.slotX} y={plot.top} width={bars[selected]!.slotW} height={baseline - plot.top} /> : null}
        <g clipPath={`url(#${clip(String(t.windowDays))})`}>
          {bars.map((b) => {
            const missing = b.missing;
            // Rounded top corners only: the rect is drawn taller and the clip cuts the rounded bottom off.
            const h = missing ? 3 : b.h;
            return (
              <rect
                key={b.dateIso}
                x={b.x.toFixed(2)}
                y={(baseline - h).toFixed(2)}
                width={b.w.toFixed(2)}
                height={(h + 4).toFixed(2)}
                rx={Math.min(4, b.w / 2)}
                className={`${missing ? "bar missing" : "bar"}${selected === b.index ? " sel" : ""}`}
              >
                <title>{`${b.dateIso}: ${missing ? "no data" : `${formatCount(b.steps)} steps`}`}</title>
              </rect>
            );
          })}
        </g>
        {goal !== null && goal > 0 ? <line className="goal-line" x1={plot.left} x2={width - plot.right} y1={yOf(goal, plot, max)} y2={yOf(goal, plot, max)} /> : null}
        {bars.map((b) =>
          labelled.has(b.index) ? (
            <text key={`x-${b.dateIso}`} className="tick" x={b.index === t.series.length - 1 && t.series.length > 8 ? width - plot.right : b.slotX + b.slotW / 2} y={baseline + 16} textAnchor={b.index === t.series.length - 1 && t.series.length > 8 ? "end" : "middle"}>
              {t.series.length <= 8 ? (b.index === t.series.length - 1 ? "Today" : shortDay(b.dateIso)) : b.index === t.series.length - 1 ? "Today" : dayMonth(b.dateIso)}
            </text>
          ) : null,
        )}
        {bars.map((b) => {
          const p = t.series[b.index]!;
          return (
            <rect
              key={`hit-${b.dateIso}`}
              ref={(el) => {
                hits.current[b.index] = el;
              }}
              className="hit"
              x={b.slotX}
              y={plot.top}
              width={b.slotW}
              height={baseline - plot.top}
              tabIndex={b.index === focusIndex ? 0 : -1}
              role="button"
              aria-label={readout(p, goal)}
              aria-pressed={selected === b.index}
              onPointerEnter={() => setSelected(b.index)}
              onClick={() => setSelected(b.index)}
              onFocus={() => setSelected(b.index)}
              onKeyDown={(ev) => move(ev, b.index)}
            />
          );
        })}
      </svg>
      <p className="readout" id="trend-readout" role="status" aria-live="polite" onPointerLeave={() => setSelected(null)}>
        {sel ? readout(sel, goal) : "Tap or hover a day to see its steps"}
      </p>
    </div>
  );
}

/** Average steps per weekday over the window, with the value written on every bar. */
export function WeekdayStrip({ series }: { series: readonly DayPoint[] }) {
  const avgs = weekdayAverages(series);
  const top = Math.max(1, ...avgs.map((a) => a.avg ?? 0));
  return (
    <section className="card" id="weekday-strip">
      <h2>Average by weekday</h2>
      <div className="weekdays" role="list">
        {avgs.map((a) => (
          <div className="wd" role="listitem" key={a.dayIndex} aria-label={a.avg === null ? `${a.label}: no data` : `${a.label}: ${formatCount(a.avg)} steps on average`}>
            <span className="wd-value">{a.avg === null ? "–" : compactCount(a.avg)}</span>
            <span className="wd-track">{a.avg === null ? null : <span className="wd-bar" style={{ height: `${Math.max(4, (a.avg / top) * 100)}%` }} />}</span>
            <span className="wd-label">{a.label[0]}</span>
          </div>
        ))}
      </div>
      <p className="muted">Over the days that have data in this period.</p>
    </section>
  );
}

/** The same numbers as the chart, as a table for screen readers and for copying. */
export function TrendTable({ series, goal }: { series: readonly DayPoint[]; goal: number | null }) {
  return (
    <details className="card" id="trend-table">
      <summary>View as table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Steps</th>
            {goal !== null ? <th scope="col">Of goal</th> : null}
          </tr>
        </thead>
        <tbody>
          {[...series].reverse().map((p) => (
            <tr key={p.dateIso}>
              <td>{longDay(p.dateIso)}</td>
              <td>{p.missing ? "no data" : formatCount(p.steps)}</td>
              {goal !== null ? <td>{p.missing ? "–" : `${goalPercent(p.steps, goal)}%`}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
