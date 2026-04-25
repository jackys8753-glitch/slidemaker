const fs = require("fs/promises");
const path = require("path");
const os = require("os");
const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const { loadSettings, saveSettings } = require("./settings");
const { VOICES, synthesizeSpeech } = require("./tts");
const { encodeSlideMovie } = require("./video");

// Force Chromium caches into a writable per-user location on Windows.
const appDataRoot = app.getPath("appData");
const appStorageRoot = path.join(appDataRoot, "SlideMaker");
app.setPath("userData", appStorageRoot);
app.setPath("sessionData", path.join(appStorageRoot, "session"));
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");
app.commandLine.appendSwitch("disable-features", "MediaRouter");

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1600,
    height: 980,
    backgroundColor: "#0B0F14",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "src", "index.html"));
}

ipcMain.handle("file:openText", async () => {
  const result = await dialog.showOpenDialog({
    title: "Select slide input file",
    properties: ["openFile"],
    filters: [
      { name: "Text/Markdown", extensions: ["txt", "md"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });

  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const filePath = result.filePaths[0];
  const content = await fs.readFile(filePath, "utf8");
  return { canceled: false, filePath, content };
});

ipcMain.handle("file:chooseLogo", async () => {
  const result = await dialog.showOpenDialog({
    title: "Choose a logo",
    properties: ["openFile"],
    filters: [
      { name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "svg"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, filePath: result.filePaths[0] };
});

ipcMain.handle("export:saveCurrentPng", async (_, payload) => {
  const { dataUrl, suggestedName } = payload || {};
  if (!dataUrl) throw new Error("Missing PNG data.");

  const saveResult = await dialog.showSaveDialog({
    title: "Export slide PNG",
    defaultPath: suggestedName || "slide.png",
    filters: [{ name: "PNG", extensions: ["png"] }],
  });
  if (saveResult.canceled || !saveResult.filePath) return { canceled: true };

  const buffer = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  await fs.writeFile(saveResult.filePath, buffer);
  return { canceled: false, filePath: saveResult.filePath };
});

ipcMain.handle("export:chooseFolder", async () => {
  const result = await dialog.showOpenDialog({
    title: "Select export folder",
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, folderPath: result.filePaths[0] };
});

ipcMain.handle("export:savePngToFolder", async (_, payload) => {
  const { folderPath, fileName, dataUrl } = payload || {};
  if (!folderPath || !fileName || !dataUrl) {
    throw new Error("Invalid export payload.");
  }
  const targetPath = path.join(folderPath, fileName);
  const buffer = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  await fs.writeFile(targetPath, buffer);
  return { ok: true, filePath: targetPath };
});

async function writeTempPngFromDataUrl(dataUrl) {
  if (!dataUrl) throw new Error("Missing PNG data.");
  const filePath = path.join(os.tmpdir(), `slidemaker-frame-${Date.now()}-${Math.random().toString(16).slice(2)}.png`);
  const buffer = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  await fs.writeFile(filePath, buffer);
  return filePath;
}

ipcMain.handle("movie:chooseFolder", async () => {
  const result = await dialog.showOpenDialog({
    title: "Select movie export folder",
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, folderPath: result.filePaths[0] };
});

ipcMain.handle("movie:saveCurrentMp4", async (_, payload) => {
  const { dataUrl, audioPath, suggestedName } = payload || {};
  if (!dataUrl || !audioPath) throw new Error("Missing movie export data.");
  const saveResult = await dialog.showSaveDialog({
    title: "Export slide movie",
    defaultPath: suggestedName || "slide.mp4",
    filters: [{ name: "MP4", extensions: ["mp4"] }],
  });
  if (saveResult.canceled || !saveResult.filePath) return { canceled: true };

  const framePath = await writeTempPngFromDataUrl(dataUrl);
  try {
    await encodeSlideMovie({
      imagePath: framePath,
      audioPath,
      outputPath: saveResult.filePath,
      width: 1080,
      height: 1920,
      preDelayMs: 1000,
      postDelayMs: 1000,
    });
    return { canceled: false, filePath: saveResult.filePath };
  } finally {
    await fs.unlink(framePath).catch(() => {});
  }
});

ipcMain.handle("movie:saveMp4ToFolder", async (_, payload) => {
  const { folderPath, fileName, dataUrl, audioPath } = payload || {};
  if (!folderPath || !fileName || !dataUrl || !audioPath) {
    throw new Error("Invalid movie export payload.");
  }
  const targetPath = path.join(folderPath, fileName);
  const framePath = await writeTempPngFromDataUrl(dataUrl);
  try {
    await encodeSlideMovie({
      imagePath: framePath,
      audioPath,
      outputPath: targetPath,
      width: 1080,
      height: 1920,
      preDelayMs: 1000,
      postDelayMs: 1000,
    });
    return { ok: true, filePath: targetPath };
  } finally {
    await fs.unlink(framePath).catch(() => {});
  }
});

ipcMain.handle("settings:get", async () => loadSettings(app));
ipcMain.handle("settings:save", async (_, nextSettings) => saveSettings(app, nextSettings || {}));

ipcMain.handle("tts:voices", async () => VOICES);
ipcMain.handle("tts:synthesize", async (_, payload) => {
  const settings = await loadSettings(app);
  const audioPath = await synthesizeSpeech({
    apiKey: settings.apiKey,
    voice: payload?.voice || settings.voice,
    script: payload?.script || "",
  });
  return { audioPath };
});

app.whenReady().then(async () => {
  await fs.mkdir(app.getPath("userData"), { recursive: true });
  await fs.mkdir(app.getPath("sessionData"), { recursive: true });
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
