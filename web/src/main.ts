/** Browser entry: renders the screens and wires the buttons. Logic lives in ui/*.ts. */
import { WebStorage } from "./data/storage.ts";
import { ProfileStore } from "./data/profiles.ts";
import { HistoryStore } from "./data/history.ts";
import { selectStepCounter, type CapacitorLike } from "./platform/nativeSteps.ts";
import { exportCsv, importCsv, loadSampleData, saveGoals, saveProfile } from "./ui/actions.ts";
import { localIsoDate } from "./ui/format.ts";
import { loadModel, type Tab } from "./ui/model.ts";
import { buildGpx, RouteStore } from "./data/routes.ts";
import { createWebLocationSource } from "./platform/location.ts";
import { RouteSession } from "./ui/routeSession.ts";
import { createWidgetSync, widgetContent, type WidgetPlugin } from "./ui/widgetContent.ts";
import { EMPTY_FORM, IDLE_ROUTE, renderProfile, renderRoute, renderShell, renderToday, renderTrend, type ProfileForm } from "./ui/screens.ts";

const storage = new WebStorage(window.localStorage);
// Inside the Android or iOS app Capacitor provides the native counter; a browser cannot count steps.
const stepCounter = selectStepCounter((window as unknown as { Capacitor?: CapacitorLike }).Capacitor, storage, () => localIsoDate(new Date()));
const root = document.getElementById("app")!;

let tab: Tab = "today";
let windowDays: 7 | 30 = 7;
let form: ProfileForm = EMPTY_FORM;
const location = createWebLocationSource(navigator.geolocation);
let session: RouteSession | null = null;
let routeMessage: string | null = null;
// The Home Screen widget exists only inside the native app; elsewhere there is nothing to update.
const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
const syncWidget = createWidgetSync(cap?.isNativePlatform?.() === true && cap.registerPlugin ? cap.registerPlugin<WidgetPlugin>("CadenceWidget") : null);

async function render(): Promise<void> {
  const m = await loadModel(storage, stepCounter, localIsoDate(new Date()));
  const route = renderRoute(m, session?.live() ?? IDLE_ROUTE, location !== null, session?.error ?? routeMessage);
  const body = tab === "today" ? renderToday(m) : tab === "trend" ? renderTrend(m, windowDays) : tab === "route" ? route : renderProfile(m, form);
  // Do not rebuild the page under a typing cursor; the Route screen updates as fixes arrive.
  root.innerHTML = renderShell(tab, body);
  void syncWidget(widgetContent(m.stepsToday, m.goals.dailySteps));
}

function fields(formEl: HTMLFormElement): Record<string, string> {
  return Object.fromEntries([...new FormData(formEl)].map(([k, v]) => [k, String(v)]));
}

function go(next: Tab): void {
  tab = next;
  if (next !== "profile") form = EMPTY_FORM;
  void render();
}

root.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-action]");
  if (!el || el.tagName === "FORM") return;
  const profiles = new ProfileStore(storage);
  const input = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";
  const attempt = (fn: () => void, notice: string) => {
    try {
      fn();
      form = { ...EMPTY_FORM, notice };
    } catch (err) {
      form = { ...EMPTY_FORM, errors: [(err as Error).message] };
    }
    void render();
  };
  switch (el.dataset["action"]) {
    case "allow-steps":
      void stepCounter.requestPermission().then(async (r) => { if (r.status === "granted") await stepCounter.start(); await render(); });
      return;
    case "route-start":
      if (location) { routeMessage = null; session = new RouteSession(location, Date.now, () => { if (tab === "route") void render(); }); void render(); }
      return;
    case "route-stop": {
      const saved = session?.finish(new RouteStore(storage), crypto.randomUUID()) ?? false;
      routeMessage = saved ? "Route saved." : "Not enough movement to save a route.";
      session = null;
      return void render();
    }
    case "delete-route": new RouteStore(storage).delete(el.dataset["id"] ?? ""); routeMessage = "Route deleted."; return void render();
    case "export-route": {
      const route = new RouteStore(storage).list().find((r) => r.id === el.dataset["id"]);
      if (!route) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buildGpx(route, `Cadence route ${new Date(route.startedAtMs).toISOString()}`)], { type: "application/gpx+xml" }));
      a.download = `cadence-route-${new Date(route.startedAtMs).toISOString().slice(0, 10)}.gpx`;
      a.click();
      URL.revokeObjectURL(a.href);
      return;
    }
    case "tab": return go(el.dataset["tab"] as Tab);
    case "window": windowDays = el.dataset["days"] === "30" ? 30 : 7; return void render();
    case "add-profile": return attempt(() => void profiles.addProfile(input("new-name")), "Profile added.");
    case "rename": return attempt(() => { const id = profiles.activeProfileId(); if (id) profiles.rename(id, input("rename")); }, "Profile renamed.");
    case "delete-profile":
      if (window.confirm("Delete this profile? Step history is kept.")) attempt(() => { const id = profiles.activeProfileId(); if (id) profiles.deleteProfile(id); }, "Profile deleted.");
      return;
    case "export": {
      const { name, text } = exportCsv(storage, localIsoDate(new Date()));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
      return;
    }
    case "sample": loadSampleData(storage, localIsoDate(new Date())); form = { ...EMPTY_FORM, notice: "Sample data loaded for the last 30 days." }; return void render();
    case "clear-history":
      if (window.confirm("Delete all step history? Profiles are kept.")) { new HistoryStore(storage).clear(); form = { ...EMPTY_FORM, notice: "Step history deleted." }; void render(); }
      return;
  }
});

root.addEventListener("change", (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === "profile-select") { new ProfileStore(storage).select(t.value); void render(); }
  if (t.id === "import-file" && t.files?.[0]) {
    void t.files[0].text().then((text) => { form = { ...EMPTY_FORM, importResult: importCsv(storage, text) }; void render(); });
  }
});

root.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target as HTMLFormElement;
  const v = fields(f);
  if (f.id === "profile-form") {
    const errors = saveProfile(storage, { height: v["height"] ?? "", weight: v["weight"] ?? "", age: v["age"] ?? "", sex: v["sex"] ?? "", stride: v["stride"] ?? "" });
    form = errors.length ? { ...EMPTY_FORM, errors } : { ...EMPTY_FORM, notice: "Profile saved." };
  } else if (f.id === "goals-form") {
    const goalErrors = saveGoals(storage, { daily: v["daily"] ?? "", weekly: v["weekly"] ?? "", monthly: v["monthly"] ?? "" });
    form = goalErrors.length ? { ...EMPTY_FORM, goalErrors } : { ...EMPTY_FORM, notice: "Goals saved." };
  }
  void render();
});

void render();

// While Today is open, pick up new steps every few seconds.
setInterval(() => {
  if (tab === "today" && !document.hidden) void render();
}, 5000);
// Counting starts at launch when permission is already granted.
void stepCounter.checkPermission().then((p) => (p.status === "granted" ? stepCounter.start() : undefined));
