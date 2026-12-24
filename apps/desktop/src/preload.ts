/**
 * Preload bridge — exposes a minimal, safe API to the renderer.
 */

import { contextBridge, ipcRenderer } from "electron";

export type DesktopStatus = {
  status: "disconnected" | "connecting" | "connected";
  paired: boolean;
};

contextBridge.exposeInMainWorld("muse", {
  getStatus: (): Promise<DesktopStatus> => ipcRenderer.invoke("get-status"),
  connect: (): Promise<void> => ipcRenderer.invoke("connect"),
  quit: (): Promise<void> => ipcRenderer.invoke("quit"),
  onStatus: (callback: (status: DesktopStatus) => void): void => {
    ipcRenderer.on("status", (_event, value: DesktopStatus) => callback(value));
  }
});
