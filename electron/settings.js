const fs = require("fs/promises");
const path = require("path");

const DEFAULT_SETTINGS = {
  apiKey: "",
  voice: "alloy",
  logoPath: "",
  styleSettings: {},
};

function getSettingsPath(app) {
  return path.join(app.getPath("userData"), "settings.json");
}

async function ensureSettingsFile(app) {
  const settingsPath = getSettingsPath(app);
  try {
    await fs.access(settingsPath);
  } catch {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(settingsPath, JSON.stringify(DEFAULT_SETTINGS, null, 2), "utf8");
  }
  return settingsPath;
}

async function loadSettings(app) {
  const settingsPath = await ensureSettingsFile(app);
  const raw = await fs.readFile(settingsPath, "utf8");
  const parsed = JSON.parse(raw);
  return { ...DEFAULT_SETTINGS, ...parsed };
}

async function saveSettings(app, nextSettings) {
  const current = await loadSettings(app);
  const merged = { ...current, ...nextSettings };
  const settingsPath = await ensureSettingsFile(app);
  await fs.writeFile(settingsPath, JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

module.exports = {
  loadSettings,
  saveSettings,
};
