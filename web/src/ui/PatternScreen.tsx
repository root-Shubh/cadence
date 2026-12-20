/** When the steps happened: one day by hour, its walks, and the week as a heat grid. */
import { useState } from "react";
import { busiestHour, clockOf, findWalks, heatLevel, hourTotals } from "../domain/pattern.ts";
import type { SlotDays } from "../data/slots.ts";
import { niceScale, roundedTopBar, tickValues } from "./charts.ts";
import { formatCount } from "./format.ts";

const W = 360;
const H = 160;
const BASE = H - 20;
const LEFT = 36;

const dayName = (iso: string, style: "short" | "long") =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en", { weekday: style, timeZone: "UTC" });

/** The last seven dates ending today, oldest first. */
export function lastWeek(todayIso: string): string[] {
  const end = Date.parse(`${todayIso}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => new Date(end - (6 - i) * 86_400_000).toISOString().slice(0, 10));
}

function HourChart({ hours, label }: { hours: number[]; label: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const scale = niceScale(Math.max(...hours));
  const slot = (W - LEFT) / 24;
  const barWidth = slot - 2;
  const x = (h: number) => LEFT + h * slot + 1;
  const y = (v: number) => BASE - (v / scale.max) * (BASE - 8);
  const at = (h: number) => `${clockOf(h * 60)} to ${clockOf((h + 1) * 60)}: ${formatCount(hours[h]!)} steps`;
  return (
    <>
      <p className="readout" aria-live="polite">
        {picked === null ? "Tap a bar to read an hour" : at(picked)}
      </p>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
        {tickValues(scale.max, scale.step).map((t) => (
          <g key={t} aria-hidden="true">
            <line className="gridline" x1={LEFT} x2={W} y1={y(t)} y2={y(t)} />
            <text className="tick" x={LEFT - 4} y={y(t) + 3} textAnchor="end">
              {t >= 1000 ? `${t / 1000}k` : t}
            </text>
          </g>
        ))}
        {hours.map((v, h) => (
          <g key={h}>
            {v > 0 ? <path className="bar" d={roundedTopBar(x(h), y(v), barWidth, BASE - y(v))} /> : null}
            <rect
              className="hit"
              x={x(h) - 1}
              y="0"
              width={barWidth + 2}
              height={BASE}
              tabIndex={0}
              role="img"
              aria-label={at(h)}
              onMouseEnter={() => setPicked(h)}
              onFocus={() => setPicked(h)}
              onClick={() => setPicked(h)}
            />
          </g>
        ))}
        {[0, 6, 12, 18].map((h) => (
          <text key={h} className="tick" x={x(h)} y={H - 6} aria-hidden="true">
            {clockOf(h * 60)}
          </text>
        ))}
      </svg>
    </>
  );
}

export function PatternScreen({ slotDays, todayIso }: { slotDays: SlotDays; todayIso: string }) {
  const week = lastWeek(todayIso);
  const [day, setDay] = useState(todayIso);
  const byDay = week.map((d) => hourTotals(slotDays[d] ?? []));
  const hours = byDay[Math.max(0, week.indexOf(day))]!;
  const walks = findWalks(slotDays[day] ?? []);
  const max = Math.max(...byDay.flat());
  const best = busiestHour(byDay);
  const empty = max === 0;

  return (
    <>
      <h1>Pattern</h1>
      {empty ? (
        <section className="card">
          <p className="muted" id="pattern-empty">
            Nothing to show yet. Steps counted on this phone appear here by time of day.
          </p>
        </section>
      ) : (
        <>
          <div className="chips">
            {[...week].reverse().map((d) => (
              <button key={d} className="chip" aria-pressed={d === day} onClick={() => setDay(d)}>
                {d === todayIso ? "Today" : dayName(d, "short")}
              </button>
            ))}
          </div>
          <section className="card">
            <h2>By hour</h2>
            <HourChart key={day} hours={hours} label={`Steps by hour, ${dayName(day, "long")}`} />
            <details>
              <summary>Table</summary>
              <table>
                <tbody>
                  {hours.map((v, h) =>
                    v > 0 ? (
                      <tr key={h}>
                        <th scope="row">{clockOf(h * 60)}</th>
                        <td>{formatCount(v)}</td>
                      </tr>
                    ) : null,
                  )}
                </tbody>
              </table>
            </details>
          </section>
          <section className="card">
            <h2>Walks</h2>
            {walks.length ? (
              <ul className="routes">
                {walks.map((w) => (
                  <li key={w.startMinute} className="route">
                    <strong>
                      {clockOf(w.startMinute)} to {clockOf(w.endMinute)}
                    </strong>
                    <span className="muted">{formatCount(w.steps)} steps</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No walk of 200 steps or more on this day.</p>
            )}
          </section>
          <section className="card">
            <h2>This week</h2>
            {best !== null ? <p className="muted">Busiest around {clockOf(best * 60)}.</p> : null}
            <div className="heat" role="table" aria-label="Steps by hour over the last seven days">
              {week.map((d, i) => (
                <div key={d} className="heat-row" role="row">
                  <span className="axis-label" role="rowheader">
                    {dayName(d, "short")}
                  </span>
                  {byDay[i]!.map((v, h) => (
                    <span
                      key={h}
                      className={`heat-cell level-${heatLevel(v, max)}`}
                      role="cell"
                      aria-label={`${clockOf(h * 60)}, ${formatCount(v)} steps`}
                      title={`${dayName(d, "short")} ${clockOf(h * 60)}: ${formatCount(v)} steps`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
