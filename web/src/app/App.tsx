/** The app shell: owns the state, talks to storage and the device, and hands plain props to the screens. */
import { useCallback, useEffect, useRef, useState } from "react";
import { buildGpx, RouteStore } from "../data/routes.ts";
import { HistoryStore } from "../data/history.ts";
import { ProfileStore } from "../data/profiles.ts";
import type { KeyValueStorage } from "../data/storage.ts";
import type { LocationSource } from "../platform/location.ts";
import type { StepCounterPlugin } from "../platform/stepCounter.ts";
import { exportCsv, importCsv, loadSampleData, saveGoals, saveProfile } from "../ui/actions.ts";
import { localIsoDate } from "../ui/format.ts";
import { loadModel, type Model, type Tab } from "../ui/model.ts";
import { RouteSession } from "../ui/routeSession.ts";
import { Onboarding } from "../ui/Onboarding.tsx";
import { isOnboarded, markOnboarded } from "../ui/onboarding.ts";
import { applyTheme, loadTheme, saveTheme, type ThemePref } from "../ui/theme.ts";
import { ProfileScreen, RouteScreen, Shell, TodayScreen, TrendScreen } from "../ui/screens.tsx";
import { EMPTY_FORM, IDLE_ROUTE, type ProfileForm } from "../ui/types.ts";
import { widgetContent, type WidgetContent } from "../ui/widgetContent.ts";

export interface AppDeps {
  readonly storage: KeyValueStorage;
  readonly stepCounter: StepCounterPlugin;
  /** null where the device cannot share its location. */
  readonly location: LocationSource | null;
  /** Tells the Home Screen widget what to show; does nothing outside the native app. */
  readonly syncWidget: (content: WidgetContent) => Promise<boolean>;
}

function download(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function App({ storage, stepCounter, location, syncWidget }: AppDeps) {
  const [tab, setTab] = useState<Tab>("today");
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [formKey, setFormKey] = useState(0);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [model, setModel] = useState<Model | null>(null);
  const [rev, setRev] = useState(0);
  const [theme, setTheme] = useState<ThemePref>(() => loadTheme(storage));
  const [onboarding, setOnboarding] = useState(() => !isOnboarded(storage));
  const session = useRef<RouteSession | null>(null);
  const tabRef = useRef<Tab>(tab);
  tabRef.current = tab;

  const reload = useCallback(() => setRev((r) => r + 1), []);

  useEffect(() => applyTheme(document.documentElement, theme), [theme]);

  useEffect(() => {
    let alive = true;
    void loadModel(storage, stepCounter, localIsoDate(new Date())).then((m) => {
      if (!alive) return;
      setModel(m);
      void syncWidget(widgetContent(m.stepsToday, m.goals.dailySteps));
    });
    return () => {
      alive = false;
    };
  }, [rev, storage, stepCounter, syncWidget]);

  // While Today is open, pick up new steps every few seconds.
  useEffect(() => {
    const id = setInterval(() => {
      if (tab === "today" && !document.hidden) reload();
    }, 5000);
    return () => clearInterval(id);
  }, [tab, reload]);

  // Counting starts at launch when permission is already granted.
  useEffect(() => {
    void stepCounter.checkPermission().then((p) => (p.status === "granted" ? stepCounter.start() : undefined));
  }, [stepCounter]);

  /** Shows a message on Profile, rebuilds its forms from storage and reloads. */
  const show = useCallback(
    (next: ProfileForm) => {
      setForm(next);
      setFormKey((k) => k + 1);
      reload();
    },
    [reload],
  );
  const attempt = (fn: () => void, notice: string) => {
    try {
      fn();
      show({ ...EMPTY_FORM, notice });
    } catch (err) {
      show({ ...EMPTY_FORM, errors: [(err as Error).message] });
    }
  };

  if (model === null) return null;
  if (onboarding) {
    return (
      <Onboarding
        canCount={model.counting.available}
        permissionNeeded={model.counting.permission !== "granted"}
        on={{
          onSaveProfile: (v) => saveProfile(storage, { height: v["height"] ?? "", weight: v["weight"] ?? "", age: v["age"] ?? "", sex: v["sex"] ?? "", stride: "" }),
          onSaveGoal: (daily) => saveGoals(storage, { daily, weekly: "", monthly: "" }),
          onAllowSteps: () => void stepCounter.requestPermission().then(async (r) => {
            if (r.status === "granted") await stepCounter.start();
            reload();
          }),
          onDone: () => {
            markOnboarded(storage);
            setOnboarding(false);
            reload();
          },
        }}
      />
    );
  }
  const profiles = new ProfileStore(storage);
  const go = (next: Tab) => {
    setTab(next);
    if (next !== "profile") setForm(EMPTY_FORM);
  };

  let body;
  if (tab === "today") {
    body = (
      <TodayScreen
        m={model}
        onAllow={() => void stepCounter.requestPermission().then(async (r) => {
          if (r.status === "granted") await stepCounter.start();
          reload();
        })}
      />
    );
  } else if (tab === "trend") {
    body = <TrendScreen m={model} windowDays={windowDays} onWindow={setWindowDays} />;
  } else if (tab === "route") {
    const live = session.current?.live() ?? IDLE_ROUTE;
    body = (
      <RouteScreen
        m={model}
        live={live}
        locationSupported={location !== null}
        message={session.current?.error ?? routeMessage}
        on={{
          onStart: () => {
            if (!location) return;
            setRouteMessage(null);
            session.current = new RouteSession(location, Date.now, () => {
              if (tabRef.current === "route") reload();
            });
            reload();
          },
          onStop: () => {
            const saved = session.current?.finish(new RouteStore(storage), crypto.randomUUID()) ?? false;
            setRouteMessage(saved ? "Route saved." : "Not enough movement to save a route.");
            session.current = null;
            reload();
          },
          onExport: (id) => {
            const route = new RouteStore(storage).list().find((r) => r.id === id);
            if (!route) return;
            const iso = new Date(route.startedAtMs).toISOString();
            download(`cadence-route-${iso.slice(0, 10)}.gpx`, new Blob([buildGpx(route, `Cadence route ${iso}`)], { type: "application/gpx+xml" }));
          },
          onDelete: (id) => {
            new RouteStore(storage).delete(id);
            setRouteMessage("Route deleted.");
            reload();
          },
        }}
      />
    );
  } else {
    body = (
      <ProfileScreen
        m={model}
        form={form}
        formKey={formKey}
        theme={theme}
        on={{
          onTheme: (next) => {
            saveTheme(storage, next);
            setTheme(next);
          },
          onSelect: (id) => {
            profiles.select(id);
            reload();
          },
          onAdd: (name) => attempt(() => void profiles.addProfile(name), "Profile added."),
          onRename: (name) =>
            attempt(() => {
              const id = profiles.activeProfileId();
              if (id) profiles.rename(id, name);
            }, "Profile renamed."),
          onDelete: () => {
            if (window.confirm("Delete this profile? Step history is kept.")) {
              attempt(() => {
                const id = profiles.activeProfileId();
                if (id) profiles.deleteProfile(id);
              }, "Profile deleted.");
            }
          },
          onSaveProfile: (v) => {
            const errors = saveProfile(storage, { height: v["height"] ?? "", weight: v["weight"] ?? "", age: v["age"] ?? "", sex: v["sex"] ?? "", stride: v["stride"] ?? "" });
            show(errors.length ? { ...EMPTY_FORM, errors } : { ...EMPTY_FORM, notice: "Profile saved." });
          },
          onSaveGoals: (v) => {
            const goalErrors = saveGoals(storage, { daily: v["daily"] ?? "", weekly: v["weekly"] ?? "", monthly: v["monthly"] ?? "" });
            show(goalErrors.length ? { ...EMPTY_FORM, goalErrors } : { ...EMPTY_FORM, notice: "Goals saved." });
          },
          onExport: () => {
            const { name, text } = exportCsv(storage, localIsoDate(new Date()));
            download(name, new Blob([text], { type: "text/csv" }));
          },
          onImport: (file) => {
            void file.text().then((text) => show({ ...EMPTY_FORM, importResult: importCsv(storage, text) }));
          },
          onSample: () => {
            loadSampleData(storage, localIsoDate(new Date()));
            show({ ...EMPTY_FORM, notice: "Sample data loaded for the last 30 days." });
          },
          onClearHistory: () => {
            if (window.confirm("Delete all step history? Profiles are kept.")) {
              new HistoryStore(storage).clear();
              show({ ...EMPTY_FORM, notice: "Step history deleted." });
            }
          },
        }}
      />
    );
  }
  return (
    <Shell tab={tab} onTab={go}>
      {body}
    </Shell>
  );
}
