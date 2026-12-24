# @muse/desktop

> **PARKED (July 2026).** Muse now executes skills server-side and runs Guardian
> via a cloud cron — no local agent is required, and the backend's `/api/agent/*`
> routes return 410. This app and `@muse/agent` are kept compiling (skills live
> in the shared `@muse/skills` package) so a future local-machine skill can
> revive them without a rewrite.

The downloadable Muse desktop agent. It wraps the shared agent runtime
(`@muse/agent/runtime`) in a small Electron tray app so users never touch a
terminal — they click **Connect this computer**, sign in via the browser, and a
`muse://` deep link pairs the agent automatically.

## How it fits together

```
Desktop app  ──click "Connect"──►  browser opens {MUSE_WEB_URL}/desktop/pair
     ▲                                            │  (user signs in, token minted)
     └──────── muse://paired?token=…&backend=… ──┘
     │
     └─ applyPairing() → agent runtime polls the backend over HTTPS
                          and runs skills in the background (tray).
```

The headless CLI (`@muse/agent`) still exists for always-on / server
deployments — the desktop app is an addition, not a replacement. Both share the
exact same runtime.

## Develop / run

```bash
# from the repo root
npm install
npm run build -w @muse/desktop   # builds shared + agent, then bundles main/preload
npm start -w @muse/desktop       # launches Electron
```

Point it at your local web app with an env var (defaults to
`http://localhost:3000`):

```bash
MUSE_WEB_URL=http://localhost:3000 npm start -w @muse/desktop
```

The agent config is stored per-user (not in the repo) at
`app.getPath("userData")/agent-config.json`.

## Package installers

```bash
npm run dist -w @muse/desktop    # electron-builder → release/
```

## Still needed before shipping (manual)

- **Icons.** Add `assets/tray.png` (menu-bar/tray icon, ~16–32px, template image
  on macOS) and `build/icon.ico` / `build/icon.icns` for the installer. The app
  runs without them but the tray icon will be blank.
- **Code signing / notarization.** Configure signing certs for
  Windows (NSIS) and Apple notarization so the installer isn't flagged. See
  electron-builder docs.
- **Production `MUSE_WEB_URL`.** Set to the deployed web URL at build time.
- **Deep-link testing.** After install, `muse://paired?token=TEST` should focus
  the app. In dev on Windows the protocol points at the electron binary + script
  path (handled in `registerProtocol`).
