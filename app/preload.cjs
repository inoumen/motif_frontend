const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "motif",
  Object.fromEntries(
    ["load", "edit", "save", "audio", "picture", "choose", "reset"].map((k) => [
      k,
      (...args) => ipcRenderer.invoke(k, ...args),
    ]),
  ),
);
