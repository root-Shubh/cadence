/** Browser entry: builds the device pieces once and mounts the app. All logic lives in app/ and ui/. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { WebStorage } from "./data/storage.ts";
import { createWebLocationSource } from "./platform/location.ts";
import { selectStepCounter, type CapacitorLike } from "./platform/nativeSteps.ts";
import { localIsoDate } from "./ui/format.ts";
import { applyTheme, loadTheme } from "./ui/theme.ts";
import { createWidgetSync, type WidgetPlugin } from "./ui/widgetContent.ts";
import "./styles/tokens.css";
import "./styles/app.css";

const storage = new WebStorage(window.localStorage);
// Apply the saved theme before the first paint so a forced light or dark theme never flashes.
applyTheme(document.documentElement, loadTheme(storage));
const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
// Inside the Android or iOS app Capacitor provides the native counter; a browser cannot count steps.
const stepCounter = selectStepCounter(cap, storage, () => localIsoDate(new Date()));
const location = createWebLocationSource(navigator.geolocation);
// The Home Screen widget exists only inside the native app; elsewhere there is nothing to update.
const syncWidget = createWidgetSync(cap?.isNativePlatform?.() === true && cap.registerPlugin ? cap.registerPlugin<WidgetPlugin>("CadenceWidget") : null);

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App storage={storage} stepCounter={stepCounter} location={location} syncWidget={syncWidget} />
  </StrictMode>,
);
