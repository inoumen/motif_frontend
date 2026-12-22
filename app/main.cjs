const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeImage,
} = require("electron");
const { DatabaseSync } = require("node:sqlite");
const { execFile } = require("node:child_process");
const path = require("node:path"),
  fs = require("node:fs");
const { decks } = require("./data.cjs");
const resources = app.isPackaged
  ? process.resourcesPath
  : path.join(__dirname, "..");
const defaults = path.join(resources, "topics");
if (process.env.MOTIF_TEST === "1" && !app.isPackaged)
  app.setPath("userData", path.resolve(".test-profile"));
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(() => {
      const db = new DatabaseSync(
        path.join(app.getPath("userData"), "motif.sqlite"),
      );
      db.exec(
        "CREATE TABLE IF NOT EXISTS data(k TEXT PRIMARY KEY,v TEXT NOT NULL)",
      );
      const get = (k) => db.prepare("SELECT v FROM data WHERE k=?").get(k)?.v;
      const put = (k, v) =>
        db.prepare("INSERT OR REPLACE INTO data VALUES(?,?)").run(k, v);
      let win = new BrowserWindow({
        width: 1280,
        height: 850,
        minWidth: 880,
        minHeight: 640,
        backgroundColor: "#f6f7fb",
        autoHideMenuBar: true,
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.removeMenu();
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      app.on("second-instance", () => {
        win.restore();
        win.focus();
      });
      function library(folder) {
        const sets = decks(folder);
        if (!sets.length) throw Error("Нет файлов вида 01_название.txt");
        return sets;
      }
      let editKey;
      ipcMain.handle("edit", (_, edits) => {
        put(editKey, JSON.stringify(edits));
      });
      ipcMain.handle("load", () => {
        let folder = get("folder") || defaults,
          sets,
          warning = "";
        // Earlier installers stored the absolute path of the bundled words folder.
        const legacy = path.join(resources, "words");
        if (path.relative(legacy, folder) === "" && !fs.existsSync(legacy)) {
          folder = defaults;
          put("folder", defaults);
        }
        try {
          sets = library(folder);
        } catch (e) {
          warning = e.message;
          folder = defaults;
          sets = library(folder);
        }
        editKey = "edits:" + (folder === defaults ? "builtin" : folder);
        return {
          edits: JSON.parse(get(editKey) || "{}"),
          sets,
          warning,
          folder,
          progress: Object.fromEntries(
            db
              .prepare("SELECT * FROM data WHERE k LIKE 'card:%'")
              .all()
              .map(({ k, v }) => [k.slice(5), JSON.parse(v)]),
          ),
        };
      });
      ipcMain.handle("choose", async () => {
        const r = await dialog.showOpenDialog(win, {
          properties: ["openDirectory"],
        });
        if (r.canceled) return false;
        library(r.filePaths[0]);
        put("folder", r.filePaths[0]);
        return true;
      });
      ipcMain.handle("reset", () => put("folder", defaults));
      ipcMain.handle("save", (_, id, value) => {
        put("card:" + id, JSON.stringify(value));
        return true;
      });
      ipcMain.handle("picture", async (_, id, action) => {
        const k = "pic:" + id;
        if (action === "set") {
          const r = await dialog.showOpenDialog(win, {
            filters: [
              { name: "Фото", extensions: ["png", "jpg", "jpeg", "webp"] },
            ],
          });
          if (!r.canceled) {
            const img = nativeImage.createFromPath(r.filePaths[0]);
            if (img.isEmpty()) throw Error("Не удалось прочитать изображение");
            const sz = img.getSize();
            put(
              k,
              img
                .resize(sz.width > sz.height ? { width: 640 } : { height: 640 })
                .toDataURL(),
            );
          }
        }
        if (action === "clear") db.prepare("DELETE FROM data WHERE k=?").run(k);
        return get(k) || "";
      });
      let pending;
      ipcMain.handle(
        "audio",
        (_, s) =>
          new Promise((resolve, reject) => {
            if (typeof s !== "string" || !s.trim() || s.length > 1000)
              return reject(Error("Текст недоступен"));
            pending?.kill();
            const cwd = path.join(resources, "voice");
            const child = execFile(
              path.join(cwd, "piper", "piper.exe"),
              [
                "--config",
                "config.json",
                "--espeak_data",
                "piper/espeak-ng-data",
                "--model",
                "fr_FR-siwis-medium.onnx",
                "--length_scale",
                "1.1",
                "--output_raw",
              ],
              {
                cwd,
                windowsHide: true,
                encoding: "buffer",
                timeout: 20000,
                maxBuffer: 5000000,
              },
              (err, a) => {
                if (pending === child) pending = null;
                if (child.killed && err?.signal) return resolve(null);
                if (err || !a.length)
                  return reject(Error("Не удалось озвучить текст"));
                resolve(new Uint8Array(a));
              },
            );
            pending = child;
            child.stdin.on("error", () => {});
            child.stdin.end(s.replace(/[\r\n]/g, " ") + "\n");
          }),
      );
      app.on("before-quit", () => pending?.kill());
      win.loadFile(path.join(__dirname, "../dist/index.html"));
    })
    .catch((e) => {
      dialog.showErrorBox("Motif", String(e));
      app.quit();
    });
app.on("window-all-closed", () => app.quit());
