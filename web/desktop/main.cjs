// Desktop shell (Linux, macOS, Windows). Loads the same web build as the phone apps.
// Offline: no network access, no remote content, no Node in the page.
const { app, BrowserWindow, session, shell } = require("electron");
const path = require("node:path");

function createWindow() {
  const win = new BrowserWindow({
    width: 480,
    height: 880,
    minWidth: 360,
    minHeight: 560,
    backgroundColor: "#0B1110",
    title: "Cadence",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  // Links never open inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event) => event.preventDefault());

  // CI self-test: CADENCE_SMOKE=1 loads the page, checks the app drew itself, then exits.
  if (process.env.CADENCE_SMOKE === "1") {
    win.webContents.on("did-fail-load", (_e, code, text) => {
      console.error("SMOKE FAIL: load failed", code, text);
      app.exit(1);
    });
    win.webContents.on("did-finish-load", async () => {
      try {
        const ok = await win.webContents.executeJavaScript(
          "new Promise((r) => setTimeout(() => r(document.querySelector(\".screen\") !== null), 1500))",
        );
        console.log(ok ? "SMOKE OK" : "SMOKE FAIL: no screen rendered");
        app.exit(ok ? 0 : 1);
      } catch (e) {
        console.error("SMOKE FAIL:", e);
        app.exit(1);
      }
    });
  }
}

app.whenReady().then(() => {
  // Nothing may leave the machine: block every request that is not a local file.
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !/^(file|devtools|data|blob):/.test(details.url) });
  });
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
