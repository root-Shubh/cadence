/** The four screens as React components. They only draw: state and storage live in app/App.tsx. */
import type { ReactNode } from "react";
import { formatCount, formatDistance, formatDuration, formatStart, goalPercent, percentLabel, progressFraction } from "./format.ts";
import type { Model, Tab } from "./model.ts";
import { RouteMap } from "./RouteMap.tsx";
import { TrendChart, TrendTable, WeekdayStrip } from "./TrendChart.tsx";
import { THEME_CHOICES, type ThemePref } from "./theme.ts";
import type { CalibrationView, LiveRoute, ProfileForm } from "./types.ts";

const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "trend", label: "Trend" },
  { id: "pattern", label: "Pattern" },
  { id: "route", label: "Route" },
  { id: "profile", label: "Profile" },
];

export function Shell({ tab, onTab, children }: { tab: Tab; onTab: (t: Tab) => void; children: ReactNode }) {
  return (
    <>
      <main className="screen" id={`screen-${tab}`}>
        {children}
      </main>
      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} className="tab" data-action="tab" data-tab={t.id} aria-current={t.id === tab} onClick={() => onTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
}

function CountingNotice({ m, onAllow }: { m: Model; onAllow: () => void }) {
  if (!m.counting.available) {
    return (
      <p className="notice" role="status">
        This device has no step counter, so steps cannot be counted here. Step counting works in the Android and iOS apps.
      </p>
    );
  }
  if (m.counting.permission !== "granted") {
    const denied = m.counting.permission === "denied";
    return (
      <div className="notice" role="status" id="permission-notice">
        <p>{denied ? "Step counting is blocked. Allow it in your phone's settings for Cadence, then try again." : "Cadence needs permission to count steps."}</p>
        <button className="primary" data-action="allow-steps" onClick={onAllow}>
          {denied ? "Try again" : "Allow step counting"}
        </button>
      </div>
    );
  }
  return null;
}

const RING_R = 102;
const RING_C = 2 * Math.PI * RING_R;

/** The goal ring: the arc is the share of the daily goal reached, capped at a full circle. */
function GoalRing({ steps, goal }: { steps: number; goal: number | null }) {
  const fraction = goal !== null ? progressFraction(steps, goal) : 0;
  return (
    <div className="ring">
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <circle className="track" cx="120" cy="120" r={RING_R} />
        <circle className="arc" cx="120" cy="120" r={RING_R} strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - fraction)} />
      </svg>
      <div className="inside">
        <p className="big" id="steps-today">
          {formatCount(steps)}
        </p>
        <p className="muted">steps today</p>
      </div>
    </div>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <div className="cell">
      <strong>{formatCount(value)}</strong>
      <span>{label}</span>
    </div>
  );
}

export function TodayScreen({ m, onAllow, onCounting }: { m: Model; onAllow: () => void; onCounting: (on: boolean) => void }) {
  const goal = m.goals.dailySteps;
  const pct = goalPercent(m.stepsToday, goal);
  const d = m.day;
  return (
    <>
      <h1>Today</h1>
      <CountingNotice m={m} onAllow={onAllow} />
      <section className="card hero">
        <GoalRing steps={m.stepsToday} goal={goal} />
        {goal !== null ? (
          <div className="goal">
            <progress className="sr-only" max={1} value={progressFraction(m.stepsToday, goal)} aria-label={`${formatCount(m.stepsToday)} of ${formatCount(goal)} steps today`} />
            <p>
              {formatCount(m.stepsToday)} of {formatCount(goal)} steps today{pct !== null ? ` (${pct}%)` : ""}
            </p>
          </div>
        ) : (
          <p className="muted">Set a daily goal in Profile</p>
        )}
        {m.backgroundCounting !== null && m.counting.permission === "granted" ? (
          <div className="counting">
            <p className="muted" role="status">
              {m.backgroundCounting ? "Counting in the background" : "Counting is paused"}
            </p>
            <button data-action="counting" className={m.backgroundCounting ? "" : "primary"} onClick={() => onCounting(!m.backgroundCounting)}>
              {m.backgroundCounting ? "Stop counting" : "Start counting"}
            </button>
          </div>
        ) : null}
      </section>
      <section className="card">
        <div className="stat">
          <span className="dot s3" aria-hidden="true" />
          <div>
            <p className="mid" id="distance">
              {d ? `${(d.distanceM / 1000).toFixed(2)} km` : "-"}
            </p>
            <p className="muted">distance walked</p>
          </div>
        </div>
      </section>
      {d !== null && m.caloriesKnown ? (
        <section className="card">
          <h2>Calories</h2>
          <div className="grid">
            <Tile value={d.totalKcal} label="total kcal" />
            <Tile value={d.activeKcal} label="active kcal" />
            <Tile value={d.bmrKcal} label="BMR kcal" />
            <Tile value={d.rmrKcal} label="RMR kcal" />
          </div>
        </section>
      ) : (
        <section className="card">
          <h2>Add your profile to see calories</h2>
          <p>Calories need your height, weight, age and sex. Set them in Profile.</p>
        </section>
      )}
    </>
  );
}

export function TrendScreen({ m, windowDays, onWindow }: { m: Model; windowDays: 7 | 30; onWindow: (d: 7 | 30) => void }) {
  const t = windowDays === 7 ? m.trend7 : m.trend30;
  const change = t.percentChangeSteps === null ? "No earlier period to compare" : `${percentLabel(t.percentChangeSteps)} vs the ${t.windowDays} days before`;
  const empty = t.avgSteps === null;
  return (
    <>
      <h1>Trend</h1>
      <div className="chips">
        {([7, 30] as const).map((d) => (
          <button key={d} className="chip" data-action="window" data-days={d} aria-pressed={d === windowDays} onClick={() => onWindow(d)}>
            {d} days
          </button>
        ))}
      </div>
      <section className="card">
        <h2>Steps per day</h2>
        <TrendChart t={t} goal={m.goals.dailySteps} />
        <p className="muted">
          {t.series[0]!.dateIso} to {t.endDateIso}
        </p>
      </section>
      <section className="card" id="trend-stats">
        {empty ? (
          <p>No step history in this period yet.</p>
        ) : (
          <>
            <p>
              <strong id="avg-steps">{formatCount(t.avgSteps!)}</strong> steps a day on average
            </p>
            <p>
              <strong>{t.avgKcal !== null && m.caloriesKnown ? formatCount(t.avgKcal) : "-"}</strong> kcal a day on average
            </p>
            <p className="muted" id="trend-change">
              {change}
            </p>
          </>
        )}
      </section>
      <WeekdayStrip series={m.trend30.series} />
      <TrendTable series={t.series} goal={m.goals.dailySteps} />
    </>
  );
}

export interface RouteHandlers {
  onStart: () => void;
  onStop: () => void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
}

export function RouteScreen({ m, live, locationSupported, message, on }: { m: Model; live: LiveRoute; locationSupported: boolean; message: string | null; on: RouteHandlers }) {
  return (
    <>
      <h1>Route</h1>
      {message ? (
        <p className="notice" role="status" id="route-message">
          {message}
        </p>
      ) : null}
      {locationSupported ? null : (
        <p className="notice" role="status">
          This device cannot share its location with Cadence.
        </p>
      )}
      <section className="card">
        <p className="big" id="route-distance">
          {formatDistance(live.distanceM)}
        </p>
        <p className="muted">
          <span id="route-time">{formatDuration(live.durationMs)}</span> · <span id="route-points">{live.points}</span> points
          {live.ignored ? ` · ${live.ignored} ignored` : ""}
        </p>
        {live.path.length > 1 ? <RouteMap points={live.path} label="Route so far" /> : null}
        {live.recording ? (
          <button className="danger" data-action="route-stop" id="route-stop" onClick={on.onStop}>
            Stop and save
          </button>
        ) : (
          <button className="primary" data-action="route-start" id="route-start" disabled={!locationSupported} onClick={on.onStart}>
            Start recording
          </button>
        )}
      </section>
      <section className="card">
        <h2>Saved routes</h2>
        {m.routes.length ? (
          <ul className="routes">
            {m.routes.map((r) => (
              <li key={r.id} className="route with-map" data-id={r.id}>
                <RouteMap points={r.points} label={`Shape of the route from ${formatStart(r.startedAtMs)}`} />
                <div>
                  <strong>{formatDistance(r.distanceM)}</strong> in {formatDuration(r.durationMs)}
                  <br />
                  <span className="muted">
                    {formatStart(r.startedAtMs)} · {r.points.length} points
                  </span>
                </div>
                <div className="row">
                  <button data-action="export-route" data-id={r.id} onClick={() => on.onExport(r.id)}>
                    GPX
                  </button>
                  <button className="danger" data-action="delete-route" data-id={r.id} onClick={() => on.onDelete(r.id)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" id="no-routes">
            No saved routes yet.
          </p>
        )}
      </section>
    </>
  );
}

function DebugPanel({ m }: { m: Model }) {
  const d = m.debug;
  const rows: [string, string][] = [
    ["Step counter", d.counter.available ? "available" : "not available"],
    ["Permission", d.counter.permission],
    ["Last sensor reading", d.lastReadAtMs === null ? "none this session" : new Date(d.lastReadAtMs).toISOString()],
    ["Profiles", String(d.counts.profiles)],
    ["Days of history", String(d.counts.historyDays)],
    ["Saved routes", String(d.counts.routes)],
    ...Object.entries(d.storageChars).map(([k, v]): [string, string] => [k, `${formatCount(v)} characters`]),
  ];
  return (
    <details className="card" id="debug-panel">
      <summary>Debug</summary>
      <table>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export interface ProfileHandlers {
  onSelect: (id: string) => void;
  onAdd: (name: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onSaveProfile: (f: Record<string, string>) => void;
  onSaveGoals: (f: Record<string, string>) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onSample: () => void;
  onClearHistory: () => void;
  onCalibrateStart: () => void;
  onCalibrateFinish: () => void;
  onTheme: (t: ThemePref) => void;
}

function ErrorList({ items }: { items: readonly string[] }) {
  return items.length ? (
    <ul className="errors" role="alert">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  ) : null;
}

const fieldsOf = (form: HTMLFormElement): Record<string, string> => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));

export function ProfileScreen({ m, form, formKey, theme, calibration, on }: { m: Model; form: ProfileForm; formKey: number; theme: ThemePref; calibration: CalibrationView | null; on: ProfileHandlers }) {
  const p = m.active;
  const val = (n: number | undefined) => (n && n > 0 ? String(n) : "");
  const imp = form.importResult;
  return (
    <>
      <h1>Profile</h1>
      {form.notice ? (
        <p className="notice" role="status" id="notice">
          {form.notice}
        </p>
      ) : null}
      <section className="card" key={`profiles-${formKey}`}>
        <h2>Profiles</h2>
        {m.profiles.length ? (
          <label>
            Active profile
            <select id="profile-select" data-action="select-profile" value={p?.id ?? ""} onChange={(ev) => on.onSelect(ev.target.value)}>
              {m.profiles.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="muted">No profile yet. Fill in the form below to create one.</p>
        )}
        <NameRow id="new-name" placeholder="New profile name" label="New profile name" button="Add" action="add-profile" onSubmit={on.onAdd} />
        {p ? (
          <div className="row">
            <input id="rename" defaultValue={p.name} aria-label="Rename profile" />
            <button data-action="rename" onClick={() => on.onRename((document.getElementById("rename") as HTMLInputElement).value)}>
              Rename
            </button>
            <button className="danger" data-action="delete-profile" onClick={on.onDelete}>
              Delete
            </button>
          </div>
        ) : null}
      </section>
      <form
        className="card"
        id="profile-form"
        key={`profile-${formKey}`}
        onSubmit={(ev) => {
          ev.preventDefault();
          on.onSaveProfile(fieldsOf(ev.currentTarget));
        }}
      >
        <h2>Body measurements</h2>
        <ErrorList items={form.errors} />
        <label>
          Height (cm)
          <input name="height" inputMode="decimal" defaultValue={val(p?.heightCm)} />
        </label>
        <label>
          Weight (kg)
          <input name="weight" inputMode="decimal" defaultValue={val(p?.weightKg)} />
        </label>
        <label>
          Age (years)
          <input name="age" inputMode="numeric" defaultValue={val(p?.age)} />
        </label>
        <label>
          Sex
          <select name="sex" defaultValue={p?.sex ?? ""}>
            <option value="">Choose</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label>
          Stride override (cm, optional)
          <input name="stride" inputMode="decimal" defaultValue={p?.strideOverrideCm ?? ""} />
        </label>
        <button type="submit" className="primary">
          Save profile
        </button>
      </form>
      {calibration ? (
        <section className="card" id="calibration">
          <h2>Calibrate stride</h2>
          <p className="muted">Walk at least 50 steps outdoors in a fairly straight line. GPS distance divided by your steps gives your stride.</p>
          {calibration.message ? (
            <p className="notice" role="status" id="calibration-message">
              {calibration.message}
            </p>
          ) : null}
          {calibration.walking ? (
            <>
              <p className="mid">
                {formatCount(calibration.walking.steps)} steps · {formatDistance(calibration.walking.distanceM)}
              </p>
              <button className="primary" data-action="calibrate-finish" onClick={on.onCalibrateFinish}>
                Finish
              </button>
            </>
          ) : (
            <button data-action="calibrate-start" onClick={on.onCalibrateStart}>
              Start walk
            </button>
          )}
        </section>
      ) : null}
      <form
        className="card"
        id="goals-form"
        key={`goals-${formKey}`}
        onSubmit={(ev) => {
          ev.preventDefault();
          on.onSaveGoals(fieldsOf(ev.currentTarget));
        }}
      >
        <h2>Step goals</h2>
        <ErrorList items={form.goalErrors} />
        <label>
          Daily
          <input name="daily" inputMode="numeric" defaultValue={m.goals.dailySteps ?? ""} placeholder="No goal" />
        </label>
        <label>
          Weekly
          <input name="weekly" inputMode="numeric" defaultValue={m.goals.weeklySteps ?? ""} placeholder="No goal" />
        </label>
        <label>
          Monthly
          <input name="monthly" inputMode="numeric" defaultValue={m.goals.monthlySteps ?? ""} placeholder="No goal" />
        </label>
        <button type="submit" className="primary">
          Save goals
        </button>
      </form>
      <section className="card" id="appearance">
        <h2>Appearance</h2>
        <div className="chips">
          {THEME_CHOICES.map((c) => (
            <button key={c.id} className="chip" data-action="theme" data-theme={c.id} aria-pressed={theme === c.id} onClick={() => on.onTheme(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </section>
      <section className="card">
        <h2>Your data</h2>
        {imp ? (
          <>
            <p className="notice" id="import-result">
              Imported {imp.rows.length} day(s); skipped {imp.errors.length}.
            </p>
            <ErrorList items={imp.errors.slice(0, 5)} />
          </>
        ) : null}
        <div className="row">
          <button data-action="export" onClick={on.onExport}>
            Export CSV
          </button>
          <label className="button">
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              id="import-file"
              hidden
              onChange={(ev) => {
                const file = ev.target.files?.[0];
                if (file) on.onImport(file);
                ev.target.value = "";
              }}
            />
          </label>
        </div>
        {m.counting.available ? null : (
          <>
            <div className="row">
              <button data-action="sample" onClick={on.onSample}>
                Load sample data
              </button>
            </div>
            <p className="muted">Sample data is for trying the screens on a device that cannot count steps.</p>
          </>
        )}
        <div className="row">
          <button className="danger" data-action="clear-history" onClick={on.onClearHistory}>
            Delete step history
          </button>
        </div>
      </section>
      <DebugPanel m={m} />
    </>
  );
}

/** A text box with a button that hands the typed name to `onSubmit` (add profile). */
function NameRow({ id, placeholder, label, button, action, onSubmit }: { id: string; placeholder: string; label: string; button: string; action: string; onSubmit: (v: string) => void }) {
  return (
    <div className="row">
      <input id={id} placeholder={placeholder} maxLength={60} aria-label={label} />
      <button data-action={action} onClick={() => onSubmit((document.getElementById(id) as HTMLInputElement).value)}>
        {button}
      </button>
    </div>
  );
}
