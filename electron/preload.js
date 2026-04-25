const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("slideMaker", {
  openTextFile: () => ipcRenderer.invoke("file:openText"),
  chooseLogoFile: () => ipcRenderer.invoke("file:chooseLogo"),
  saveCurrentPng: (payload) => ipcRenderer.invoke("export:saveCurrentPng", payload),
  chooseExportFolder: () => ipcRenderer.invoke("export:chooseFolder"),
  savePngToFolder: (payload) => ipcRenderer.invoke("export:savePngToFolder", payload),
  saveCurrentMp4: (payload) => ipcRenderer.invoke("movie:saveCurrentMp4", payload),
  chooseMovieFolder: () => ipcRenderer.invoke("movie:chooseFolder"),
  saveMp4ToFolder: (payload) => ipcRenderer.invoke("movie:saveMp4ToFolder", payload),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (settings) => ipcRenderer.invoke("settings:save", settings),
  getVoices: () => ipcRenderer.invoke("tts:voices"),
  synthesizeSpeech: (payload) => ipcRenderer.invoke("tts:synthesize", payload),
});
