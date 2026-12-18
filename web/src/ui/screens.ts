/** Screen markup as strings. Every piece of user text goes through escapeHtml. */
import type { CsvImportResult } from "../data/csv.ts";
import { escapeHtml as e, formatCount, formatDistance, formatDuration, formatStart, goalPercent, progressFraction } from "./format.ts";
import type { Model, Tab } from "./model.ts";
import type { TrendSummary } from "../domain/trend.ts";

export interface ProfileForm {
  readonly errors: readonly string[];
  readonly goalErrors: readonly string[];
  readonly notice: string | null;
  readonly importResult: CsvImportResult | null;
}
export const EMPTY_FORM: ProfileForm = { errors: [], goalErrors: [], notice: null, importResult: null };

const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "trend", label: "Trend" },
  { id: "route", label: "Route" },
  { id: "profile", label: "Profile" },
];

export function renderShell(tab: Tab, body: string): string {
  const nav = TABS.map(
    (t) => `<button class="tab" data-action="tab" data-tab="${t.id}" aria-current="${t.id === tab}">${t.label}</button>`,
  ).join("");
  return `<main class="screen" id="screen-${tab}">${body}</main><nav class="tabs" aria-label="Sections">${nav}</nav>`;
}

function countingNotice(m: Model): string {
  if (!m.counting.available) {
    return `<p class="notice" role="status">This device has no step counter, so steps cannot be counted here. Step counting works in the Android and iOS apps.</p>`;
  }
  if (m.counting.permission !== "granted") {
    const denied = m.counting.permission === "denied";
    return `<div class="notice" role="status" id="permission-notice"><p>${denied ? "Step counting is blocked. Allow it in your phone's settings for Cadence, then try again." : "Cadence needs permission to count steps."}</p><button class="primary" data-action="allow-steps">${denied ? "Try again" : "Allow step counting"}</button></div>`;
  }
  return "";
}

export function renderToday(m: Model): string {
  const goal = m.goals.dailySteps;
  const pct = goalPercent(m.stepsToday, goal);
  const goalLine =
    goal !== null
      ? `<div class="goal"><progress max="1" value="${progressFraction(m.stepsToday, goal)}" aria-label="${formatCount(m.stepsToday)} of ${formatCount(goal)} steps today"></progress><p>${formatCount(m.stepsToday)} of ${formatCount(goal)} steps today${pct !== null ? ` (${pct}%)` : ""}</p></div>`
      : `<p class="muted">Set a daily goal in Profile</p>`;
  let calories: string;
  if (m.day !== null && m.caloriesKnown) {
    const d = m.day;
    const cell = (v: number, l: string) => `<div class="cell"><strong>${formatCount(v)}</strong><span>${l}</span></div>`;
    calories = `<section class="card"><h2>Calories</h2><div class="grid">${cell(d.totalKcal, "total kcal")}${cell(d.activeKcal, "active kcal")}${cell(d.bmrKcal, "BMR kcal")}${cell(d.rmrKcal, "RMR kcal")}</div></section>`;
  } else {
    calories = `<section class="card"><h2>Add your profile to see calories</h2><p>Calories need your height, weight, age and sex. Set them in Profile.</p></section>`;
  }
  return `<h1>Today</h1>${countingNotice(m)}
<section class="card hero"><p class="big" id="steps-today">${formatCount(m.stepsToday)}</p><p class="muted">steps today</p>${goalLine}</section>
<section class="card"><p class="mid" id="distance">${m.day ? (m.day.distanceM / 1000).toFixed(2) + " km" : "-"}</p><p class="muted">distance walked</p></section>${calories}`;
}

function bars(t: TrendSummary): string {
  const max = Math.max(1, ...t.series.map((p) => p.steps));
  const w = 100 / t.series.length;
  const rects = t.series
    .map((p, i) => {
      const h = (p.steps / max) * 100;
      return `<rect x="${(i * w + w * 0.12).toFixed(2)}" y="${(100 - h).toFixed(2)}" width="${(w * 0.76).toFixed(2)}" height="${h.toFixed(2)}" class="${p.missing ? "bar missing" : "bar"}"><title>${p.dateIso}: ${p.missing ? "no data" : formatCount(p.steps) + " steps"}</title></rect>`;
    })
    .join("");
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="chart" role="img" aria-label="Steps per day, last ${t.windowDays} days">${rects}</svg>`;
}

/** "+12%", "-8%", "0%": rounds first so a tiny drop never prints as "-0%". */
export function percentLabel(value: number): string {
  const r = Math.round(value);
  return r > 0 ? `+${r}%` : `${r === 0 ? 0 : r}%`;
}

export function renderTrend(m: Model, windowDays: 7 | 30): string {
  const t = windowDays === 7 ? m.trend7 : m.trend30;
  const change =
    t.percentChangeSteps === null
      ? "No earlier period to compare"
      : `${percentLabel(t.percentChangeSteps)} vs the ${t.windowDays} days before`;
  const toggle = ([7, 30] as const)
    .map((d) => `<button class="chip" data-action="window" data-days="${d}" aria-pressed="${d === windowDays}">${d} days</button>`)
    .join("");
  const empty = t.avgSteps === null;
  return `<h1>Trend</h1><div class="chips">${toggle}</div>
<section class="card">${bars(t)}<p class="muted">${t.series[0]!.dateIso} to ${t.endDateIso}</p></section>
<section class="card" id="trend-stats">${
    empty
      ? `<p>No step history in this period yet.</p>`
      : `<p><strong id="avg-steps">${formatCount(t.avgSteps!)}</strong> steps a day on average</p><p><strong>${t.avgKcal !== null && m.caloriesKnown ? formatCount(t.avgKcal) : "-"}</strong> kcal a day on average</p><p class="muted" id="trend-change">${change}</p>`
  }</section>`;
}

/** What the Route screen shows about a recording in progress. */
export interface LiveRoute {
  readonly recording: boolean;
  readonly distanceM: number;
  readonly durationMs: number;
  readonly points: number;
  readonly ignored: number;
}
export const IDLE_ROUTE: LiveRoute = { recording: false, distanceM: 0, durationMs: 0, points: 0, ignored: 0 };

export function renderRoute(m: Model, live: LiveRoute, locationSupported: boolean, message: string | null): string {
  const items = m.routes
    .map(
      (r) => `<li class="route" data-id="${e(r.id)}"><div><strong>${formatDistance(r.distanceM)}</strong> in ${formatDuration(r.durationMs)}<br><span class="muted">${formatStart(r.startedAtMs)} · ${r.points.length} points</span></div><div class="row"><button data-action="export-route" data-id="${e(r.id)}">GPX</button><button class="danger" data-action="delete-route" data-id="${e(r.id)}">Delete</button></div></li>`,
    )
    .join("");
  return `<h1>Route</h1>${message ? `<p class="notice" role="status" id="route-message">${e(message)}</p>` : ""}
${locationSupported ? "" : `<p class="notice" role="status">This device cannot share its location with Cadence.</p>`}
<section class="card"><p class="big" id="route-distance">${formatDistance(live.distanceM)}</p>
<p class="muted"><span id="route-time">${formatDuration(live.durationMs)}</span> · <span id="route-points">${live.points}</span> points${live.ignored ? ` · ${live.ignored} ignored` : ""}</p>
${live.recording ? `<button class="danger" data-action="route-stop" id="route-stop">Stop and save</button>` : `<button class="primary" data-action="route-start" id="route-start"${locationSupported ? "" : " disabled"}>Start recording</button>`}</section>
<section class="card"><h2>Saved routes</h2>${items ? `<ul class="routes">${items}</ul>` : `<p class="muted" id="no-routes">No saved routes yet.</p>`}</section>`;
}

function renderDebug(m: Model): string {
  const d = m.debug;
  const row = (k: string, v: string) => `<tr><th scope="row">${e(k)}</th><td>${e(v)}</td></tr>`;
  const t = d.tracker;
  const rows = [
    row("Step counter", d.counter.available ? "available" : "not available"),
    row("Permission", d.counter.permission),
    row("Last sensor reading", d.lastReadAtMs === null ? "none this session" : new Date(d.lastReadAtMs).toISOString()),
    row("Tracker", t ? `${t.dateIso}: ${t.steps} steps, sensor ${t.lastValue}` : "no sensor state saved"),
    row("Profiles", String(d.counts.profiles)),
    row("Days of history", String(d.counts.historyDays)),
    row("Saved routes", String(d.counts.routes)),
    ...Object.entries(d.storageChars).map(([k, v]) => row(k, `${formatCount(v)} characters`)),
  ].join("");
  return `<details class="card" id="debug-panel"><summary>Debug</summary><table>${rows}</table></details>`;
}

export function renderProfile(m: Model, f: ProfileForm): string {
  const p = m.active;
  const val = (n: number | undefined) => (n && n > 0 ? String(n) : "");
  const sexOpt = (v: string, l: string) => `<option value="${v}"${p?.sex === v ? " selected" : ""}>${l}</option>`;
  const list = (items: readonly string[]) =>
    items.length ? `<ul class="errors" role="alert">${items.map((x) => `<li>${e(x)}</li>`).join("")}</ul>` : "";
  const switcher = m.profiles
    .map((x) => `<option value="${e(x.id)}"${x.id === p?.id ? " selected" : ""}>${e(x.name)}</option>`)
    .join("");
  const imp = f.importResult
    ? `<p class="notice" id="import-result">Imported ${f.importResult.rows.length} day(s); skipped ${f.importResult.errors.length}.</p>${list(f.importResult.errors.slice(0, 5))}`
    : "";
  return `<h1>Profile</h1>${f.notice ? `<p class="notice" role="status" id="notice">${e(f.notice)}</p>` : ""}
<section class="card"><h2>Profiles</h2>
${m.profiles.length ? `<label>Active profile<select id="profile-select" data-action="select-profile">${switcher}</select></label>` : `<p class="muted">No profile yet. Fill in the form below to create one.</p>`}
<div class="row"><input id="new-name" placeholder="New profile name" maxlength="60" aria-label="New profile name"><button data-action="add-profile">Add</button></div>
${p ? `<div class="row"><input id="rename" value="${e(p.name)}" aria-label="Rename profile"><button data-action="rename">Rename</button><button class="danger" data-action="delete-profile">Delete</button></div>` : ""}
</section>
<form class="card" id="profile-form" data-action="save-profile"><h2>Body measurements</h2>${list(f.errors)}
<label>Height (cm)<input name="height" inputmode="decimal" value="${val(p?.heightCm)}"></label>
<label>Weight (kg)<input name="weight" inputmode="decimal" value="${val(p?.weightKg)}"></label>
<label>Age (years)<input name="age" inputmode="numeric" value="${val(p?.age)}"></label>
<label>Sex<select name="sex"><option value="">Choose</option>${sexOpt("MALE", "Male")}${sexOpt("FEMALE", "Female")}${sexOpt("OTHER", "Other")}</select></label>
<label>Stride override (cm, optional)<input name="stride" inputmode="decimal" value="${p?.strideOverrideCm ?? ""}"></label>
<button type="submit" class="primary">Save profile</button></form>
<form class="card" id="goals-form" data-action="save-goals"><h2>Step goals</h2>${list(f.goalErrors)}
<label>Daily<input name="daily" inputmode="numeric" value="${m.goals.dailySteps ?? ""}" placeholder="No goal"></label>
<label>Weekly<input name="weekly" inputmode="numeric" value="${m.goals.weeklySteps ?? ""}" placeholder="No goal"></label>
<label>Monthly<input name="monthly" inputmode="numeric" value="${m.goals.monthlySteps ?? ""}" placeholder="No goal"></label>
<button type="submit" class="primary">Save goals</button></form>
<section class="card"><h2>Your data</h2>${imp}
<div class="row"><button data-action="export">Export CSV</button><label class="button">Import CSV<input type="file" accept=".csv,text/csv" id="import-file" hidden></label></div>
${m.counting.available ? "" : `<div class="row"><button data-action="sample">Load sample data</button></div><p class="muted">Sample data is for trying the screens on a device that cannot count steps.</p>`}
<div class="row"><button class="danger" data-action="clear-history">Delete step history</button></div></section>
${renderDebug(m)}`;
}
