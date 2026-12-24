/**
 * Muse desktop agent — Electron main process.
 *
 * Wraps the shared agent runtime (`@muse/agent/runtime`) in a lightweight tray
 * app so non-technical users never touch a terminal. Responsibilities:
 *   - Pairing via a `muse://paired?token=…&ws=…` deep link (opened by the web
 *     app after the user authenticates in their browser).
 *   - Running the agent in the background and reflecting its connection status
 *     in the tray + window.
 *   - Launch-at-login so the computer stays reachable from the phone.
 *
 * IMPORTANT: `MUSE_CONFIG_PATH` must be set before the agent runtime is imported
 * (its config module reads it at load time), so the runtime is loaded lazily via
 * dynamic import after Electron is ready and the user-data path is known.
 */

import path from "node:path";
import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, Tray } from "electron";

// The agent runtime is an ESM workspace package bundled in by esbuild at build
// time. We describe its shape locally to avoid ESM/CJS type-resolution friction
// at typecheck (the real module is loaded via dynamic import below).
type AgentConnectionStatus = "disconnected" | "connecting" | "connected";

type Runtime = {
  getConnectionStatus(): AgentConnectionStatus;
  onConnectionStatusChange(listener: (status: AgentConnectionStatus) => void): () => void;
  isPaired(): boolean;
  startAgent(): number;
  stopAgent(): void;
  applyPairing(pairing: { token: string; url?: string }): void;
};

// Where the web app lives — override in production (e.g. https://muse.app).
const MUSE_WEB_URL = process.env.MUSE_WEB_URL ?? "http://localhost:3000";
const PAIR_PATH = "/desktop/pair";

let runtime: Runtime | null = null;
let tray: Tray | null = null;
let win: BrowserWindow | null = null;
let status: AgentConnectionStatus = "disconnected";
let isQuitting = false;

// ── Single instance (required so deep links reach the running app) ────────────

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    // On Windows the deep link arrives as a CLI argument to the second instance.
    const deepLink = argv.find((arg) => arg.startsWith("muse://"));
    if (deepLink) {
      handleDeepLink(deepLink);
    }
    showWindow();
  });

  // On macOS the deep link arrives via open-url.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  void app.whenReady().then(init);
}

// ── Deep-link pairing ─────────────────────────────────────────────────────────

function handleDeepLink(rawUrl: string): void {
  try {
    const url = new URL(rawUrl);

    // muse://paired?token=…&backend=… → host is "paired"
    if (url.host !== "paired") {
      return;
    }

    const token = url.searchParams.get("token");
    const backend = url.searchParams.get("backend") ?? undefined;

    if (token && runtime) {
      runtime.applyPairing({ token, url: backend });
      showWindow();
    }
  } catch {
    // Ignore malformed links.
  }
}

// ── Runtime wiring ────────────────────────────────────────────────────────────

async function init(): Promise<void> {
  registerProtocol();

  // Point the agent config at a writable per-user location before loading it.
  process.env.MUSE_CONFIG_PATH = path.join(app.getPath("userData"), "agent-config.json");
  runtime = (await import("@muse/agent/runtime")) as unknown as Runtime;

  status = runtime.getConnectionStatus();
  runtime.onConnectionStatusChange((next: AgentConnectionStatus) => {
    status = next;
    updateTray();
    win?.webContents.send("status", buildStatus());
  });

  createTray();

  if (runtime.isPaired()) {
    runtime.startAgent();
  } else {
    // First run — show the window so the user can connect.
    showWindow();
  }

  updateTray();
}

function registerProtocol(): void {
  if (process.defaultApp && process.argv.length >= 2) {
    // Dev: electron is launched with a script path argument.
    app.setAsDefaultProtocolClient("muse", process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient("muse");
  }
}

// ── Window ────────────────────────────────────────────────────────────────────

function showWindow(): void {
  if (win) {
    win.show();
    win.focus();
    return;
  }

  win = new BrowserWindow({
    width: 420,
    height: 520,
    resizable: false,
    fullscreenable: false,
    title: "Muse",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  void win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  win.on("close", (event) => {
    // Keep running in the tray instead of quitting.
    if (!isQuitting) {
      event.preventDefault();
      win?.hide();
    }
  });

  win.on("closed", () => {
    win = null;
  });
}

// ── Tray ──────────────────────────────────────────────────────────────────────

function trayImage(): Electron.NativeImage {
  const iconPath = path.join(__dirname, "..", "assets", "tray.png");
  const image = nativeImage.createFromPath(iconPath);
  return image.isEmpty() ? nativeImage.createEmpty() : image;
}

function statusLabel(): string {
  switch (status) {
    case "connected":
      return "● Connected";
    case "connecting":
      return "○ Connecting…";
    default:
      return runtime?.isPaired() ? "○ Offline" : "○ Not connected";
  }
}

function createTray(): void {
  try {
    tray = new Tray(trayImage());
    tray.setToolTip("Muse");
    tray.on("click", () => showWindow());
  } catch {
    // Some platforms reject an empty tray image; the app still works via window.
    tray = null;
  }
}

function updateTray(): void {
  if (!tray) {
    return;
  }

  const loginEnabled = app.getLoginItemSettings().openAtLogin;

  const menu = Menu.buildFromTemplate([
    { label: statusLabel(), enabled: false },
    { type: "separator" },
    {
      label: runtime?.isPaired() ? "Reconnect this computer" : "Connect this computer",
      click: () => void openPairing()
    },
    { label: "Open Muse dashboard", click: () => void shell.openExternal(MUSE_WEB_URL) },
    { type: "separator" },
    {
      label: "Launch at login",
      type: "checkbox",
      checked: loginEnabled,
      click: (item) => {
        app.setLoginItemSettings({ openAtLogin: item.checked });
        updateTray();
      }
    },
    {
      label: "Quit Muse",
      click: () => {
        isQuitting = true;
        runtime?.stopAgent();
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(menu);
  tray.setToolTip(`Muse — ${statusLabel().replace(/^[●○]\s*/, "")}`);
}

// ── Pairing ───────────────────────────────────────────────────────────────────

async function openPairing(): Promise<void> {
  await shell.openExternal(`${MUSE_WEB_URL}${PAIR_PATH}`);
}

function buildStatus(): { status: AgentConnectionStatus; paired: boolean } {
  return { status, paired: runtime?.isPaired() ?? false };
}

// ── IPC (renderer → main) ─────────────────────────────────────────────────────

ipcMain.handle("get-status", () => buildStatus());
ipcMain.handle("connect", () => openPairing());
ipcMain.handle("quit", () => {
  isQuitting = true;
  runtime?.stopAgent();
  app.quit();
});

// Stay alive in the tray when all windows are closed. Registering a handler
// that does NOT quit suppresses Electron's default quit-on-last-window.
app.on("window-all-closed", () => {
  /* keep running in the tray */
});
