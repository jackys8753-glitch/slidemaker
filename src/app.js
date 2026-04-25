const parseSlidesFn = window.slideParser && window.slideParser.parseSlides;
const debugLog = typeof window.__debugLog === "function" ? window.__debugLog : () => {};
const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1920;

const state = {
  slides: [],
  currentIndex: 0,
  diagnostics: [],
  settings: null,
  voices: [],
  audioUrl: "",
  isExportMode: false,
  exportSnapshot: null,
  isPlayingSlides: false,
  slidePlayToken: null,
  isExportingMp4: false,
};
let stylePersistTimer = null;
let styleControlsInitialized = false;

const styleDefaults = {
  headlineFont: "Inter",
  subFont: "Inter",
  bodyFont: "Inter",
  headlineColor: "#E5E7EB",
  subColor: "#B6C0D4",
  bodyColor: "#B6C0D4",
  headerColor: "#B6C0D4",
  headlineSize: 128,
  subSize: 56,
  bodySize: 48,
  bodyLineHeight: 145,
  bodyIndent: 24,
  yesNoIcons: "on",
  yesIconColor: "#22C55E",
  noIconColor: "#EF4444",
  ctaSize: 24,
  headerSize: 30,
  spacing: 100,
  logoSize: 300,
  bgStart: "#0B1220",
  bgMid: "#0F1B3D",
  bgEnd: "#1A2A5A",
};

const el = {
  inputText: document.getElementById("inputText"),
  parseButton: document.getElementById("parseButton"),
  loadFileButton: document.getElementById("loadFileButton"),
  logoButton: document.getElementById("logoButton"),
  settingsButton: document.getElementById("settingsButton"),
  statusMessage: document.getElementById("statusMessage"),
  diagnostics: document.getElementById("diagnostics"),
  prevButton: document.getElementById("prevButton"),
  nextButton: document.getElementById("nextButton"),
  slideCounter: document.getElementById("slideCounter"),
  exportCurrentButton: document.getElementById("exportCurrentButton"),
  exportAllButton: document.getElementById("exportAllButton"),
  playSlidesButton: document.getElementById("playSlidesButton"),
  stopSlidesButton: document.getElementById("stopSlidesButton"),
  exportCurrentMp4Button: document.getElementById("exportCurrentMp4Button"),
  exportAllMp4Button: document.getElementById("exportAllMp4Button"),
  voiceSelect: document.getElementById("voiceSelect"),
  playScriptButton: document.getElementById("playScriptButton"),
  stopScriptButton: document.getElementById("stopScriptButton"),
  headlineText: document.getElementById("headlineText"),
  subHeadlineText: document.getElementById("subHeadlineText"),
  bodyText: document.getElementById("bodyText"),
  ctaButton: document.getElementById("ctaButton"),
  logoImage: document.getElementById("logoImage"),
  slideCard: document.getElementById("slideCard"),
  slideViewport: document.getElementById("slideViewport"),
  cardStage: document.querySelector(".card-stage"),
  settingsDialog: document.getElementById("settingsDialog"),
  apiKeyInput: document.getElementById("apiKeyInput"),
  saveSettings: document.getElementById("saveSettings"),
  cancelSettings: document.getElementById("cancelSettings"),
  audioPlayer: document.getElementById("audioPlayer"),
  styleHeadlineFont: document.getElementById("styleHeadlineFont"),
  styleHeadlineColor: document.getElementById("styleHeadlineColor"),
  styleHeadlineSize: document.getElementById("styleHeadlineSize"),
  styleSubFont: document.getElementById("styleSubFont"),
  styleSubColor: document.getElementById("styleSubColor"),
  styleSubSize: document.getElementById("styleSubSize"),
  styleBodyFont: document.getElementById("styleBodyFont"),
  styleBodyColor: document.getElementById("styleBodyColor"),
  styleBodySize: document.getElementById("styleBodySize"),
  styleBodyLineHeight: document.getElementById("styleBodyLineHeight"),
  styleBodyIndent: document.getElementById("styleBodyIndent"),
  styleYesNoIcons: document.getElementById("styleYesNoIcons"),
  styleLogoSize: document.getElementById("styleLogoSize"),
  styleCtaSize: document.getElementById("styleCtaSize"),
  styleYesIconColor: document.getElementById("styleYesIconColor"),
  styleNoIconColor: document.getElementById("styleNoIconColor"),
  styleHeaderSize: document.getElementById("styleHeaderSize"),
  styleHeaderColor: document.getElementById("styleHeaderColor"),
  styleSpacing: document.getElementById("styleSpacing"),
  styleBgStart: document.getElementById("styleBgStart"),
  styleBgMid: document.getElementById("styleBgMid"),
  styleBgEnd: document.getElementById("styleBgEnd"),
  resetStylesButton: document.getElementById("resetStylesButton"),
};

function setStatus(message, isError = false) {
  debugLog(`STATUS ${isError ? "ERROR" : "INFO"}: ${message}`);
  el.statusMessage.textContent = message;
  el.statusMessage.classList.toggle("error", Boolean(isError));
}

function hasRuntimeApis() {
  const ok = Boolean(window.slideExport && parseSlidesFn);
  if (!ok) {
    setStatus("Core scripts failed to initialize. Restart app and check diagnostics.", true);
  }
  return ok;
}

function hasElectronBridge() {
  const ok = Boolean(window.slideMaker);
  if (!ok) {
    setStatus("Electron bridge unavailable. File, export, logo, settings, and voice actions are disabled.", true);
  }
  return ok;
}

function setDiagnostics(items) {
  el.diagnostics.textContent = items.length ? items.join("\n") : "No parsing issues.";
}

function getCurrentSlide() {
  return state.slides[state.currentIndex];
}

function sanitizeName(value, fallback) {
  const safe = String(value || fallback || "slide").replace(/[^a-z0-9-_]/gi, "_");
  return safe || fallback || "slide";
}

function toFileUrl(filePath) {
  const normalized = String(filePath || "").replace(/\\/g, "/");
  const prefixed = normalized.match(/^[A-Za-z]:\//) ? `/${normalized}` : normalized;
  return encodeURI(`file://${prefixed}`);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function colorizeNextWord(text, colorClass) {
  const match = String(text).match(/^(\s*)(\S+)([\s\S]*)$/);
  if (!match) {
    return { html: escapeHtml(text), consumed: false };
  }
  const [, leading, word, trailing] = match;
  return {
    html: `${escapeHtml(leading)}<span class="token-next-word token-next-word--${colorClass}">${escapeHtml(
      word
    )}</span>${escapeHtml(trailing)}`,
    consumed: true,
  };
}

function formatTokenizedInlineText(rawText) {
  const tokenMap = {
    yes: { icon: "✅", className: "yes" },
    no: { icon: "❌", className: "no" },
    check: { icon: "✅", className: "yes" },
    cross: { icon: "❌", className: "no" },
    warning: { icon: "⚠️", className: "warning" },
    info: { icon: "ℹ️", className: "info" },
    star: { icon: "⭐", className: "star" },
  };
  const colorTokenMap = {
    red: "custom-red",
    green: "custom-green",
    blue: "custom-blue",
    cyan: "custom-cyan",
    yellow: "custom-yellow",
    orange: "custom-orange",
    purple: "custom-purple",
  };
  const iconsEnabled = (el.styleYesNoIcons && el.styleYesNoIcons.value) !== "off";
  let pendingColorClass = "";
  const pieces = [];
  const text = String(rawText || "");
  const tokenRegex = /<([^>]*)>/g;
  let lastIndex = 0;
  let match = tokenRegex.exec(text);

  const appendText = (value) => {
    const segment = String(value || "");
    if (!segment) return;
    if (pendingColorClass) {
      const next = colorizeNextWord(segment, pendingColorClass);
      pieces.push(next.html);
      if (next.consumed) {
        pendingColorClass = "";
      }
      return;
    }
    pieces.push(escapeHtml(segment));
  };

  while (match) {
    appendText(text.slice(lastIndex, match.index));
    const rawToken = String(match[1] || "");
    const token = rawToken.trim();
    const tokenKey = token.toLowerCase();

    if (token === "") {
      // Suppress raw empty token: <>
    } else if (tokenKey === "lf") {
      pieces.push("<br />");
    } else {
      const quotedSpaces = token.match(/^"(\s*)"$/);
      if (quotedSpaces) {
        const spacing = quotedSpaces[1];
        if (spacing.length) {
          pieces.push(`<span class="token-spaces">${"&nbsp;".repeat(spacing.length)}</span>`);
        }
      } else if (tokenMap[tokenKey]) {
        const tokenMeta = tokenMap[tokenKey];
        if (iconsEnabled) {
          pieces.push(
            `<span class="token-icon token-icon--${tokenMeta.className}" aria-hidden="true">${tokenMeta.icon}</span>`
          );
        }
      } else if (colorTokenMap[tokenKey]) {
        pendingColorClass = colorTokenMap[tokenKey];
      } else {
        appendText(token);
      }
    }

    lastIndex = match.index + match[0].length;
    match = tokenRegex.exec(text);
  }

  appendText(text.slice(lastIndex));
  return pieces.join("");
}

function formatBodyLine(rawLine) {
  const normalized = String(rawLine || "");
  if (normalized.trim().toLowerCase() === "<lf>") {
    return '<span class="body-line body-line--blank">&nbsp;</span>';
  }
  const formattedHtml = formatTokenizedInlineText(normalized);
  if (!formattedHtml.trim()) {
    return '<span class="body-line body-line--blank">&nbsp;</span>';
  }
  return `<span class="body-line"><span class="body-line-text">${formattedHtml}</span></span>`;
}

function renderRichBlock(node, text, emptyFallback) {
  const normalized = String(text || "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const html = lines
    .map((line) => {
      if (line.trim().toLowerCase() === "<lf>") {
        return "<br />";
      }
      return formatTokenizedInlineText(line);
    })
    .join("<br />");
  node.innerHTML = html || escapeHtml(emptyFallback || "");
}

function renderBodyContent(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const html = lines.map((line) => formatBodyLine(line)).join("");
  el.bodyText.innerHTML = html;
}

function renderLogo() {
  const logoPath = state.settings && state.settings.logoPath;
  if (!logoPath) {
    el.logoImage.style.display = "none";
    return;
  }
  const logoUrl = toFileUrl(logoPath);
  el.logoImage.onerror = () => {
    debugLog(`Logo load failed: ${logoPath}`);
    setStatus("Logo selected but could not be displayed. Try a PNG/JPG in a simple local path.", true);
  };
  el.logoImage.onload = () => {
    debugLog(`Logo loaded: ${logoPath}`);
  };
  el.logoImage.src = logoUrl;
  el.logoImage.style.display = "block";
}

function renderSlide(index = state.currentIndex) {
  if (!state.slides.length) {
    state.currentIndex = 0;
    el.slideCounter.textContent = "0 / 0";
    renderRichBlock(el.headlineText, "Paste content and click Parse Slides", "Paste content and click Parse Slides");
    renderRichBlock(el.subHeadlineText, "Sub-headline appears here", "Sub-headline appears here");
    renderBodyContent("Body text appears here.");
    el.ctaButton.textContent = "Learn More";
    autoSizeSlideText();
    updateViewportScale();
    return;
  }

  state.currentIndex = Math.max(0, Math.min(index, state.slides.length - 1));
  const slide = getCurrentSlide();
  el.slideCounter.textContent = `${state.currentIndex + 1} / ${state.slides.length}`;
  renderRichBlock(el.headlineText, slide.headline, "");
  renderRichBlock(el.subHeadlineText, slide.subHeadline || "", "");
  renderBodyContent(slide.body || "");
  el.ctaButton.textContent = slide.cta || "Learn More";
  autoSizeSlideText();
  updateViewportScale();
}

function autoFitText(node, { min, max, maxLines, lineHeight }) {
  if (!node) return;
  let size = max;
  node.style.fontSize = `${size}px`;
  node.style.lineHeight = String(lineHeight);
  node.style.maxHeight = `${Math.floor(size * lineHeight * maxLines)}px`;
  node.style.overflow = "hidden";

  while (size > min && node.scrollHeight > node.clientHeight + 1) {
    size -= 1;
    node.style.fontSize = `${size}px`;
    node.style.maxHeight = `${Math.floor(size * lineHeight * maxLines)}px`;
  }
}

function autoSizeSlideText() {
  const h = Number(el.styleHeadlineSize.value || styleDefaults.headlineSize);
  const s = Number(el.styleSubSize.value || styleDefaults.subSize);
  const b = Number(el.styleBodySize.value || styleDefaults.bodySize);
  const bodyLineHeight = Number(el.styleBodyLineHeight.value || styleDefaults.bodyLineHeight) / 100;
  autoFitText(el.headlineText, { min: Math.max(28, Math.floor(h * 0.55)), max: h, maxLines: 3, lineHeight: 1.1 });
  autoFitText(el.subHeadlineText, { min: Math.max(16, Math.floor(s * 0.55)), max: s, maxLines: 2, lineHeight: 1.35 });
  autoFitText(el.bodyText, {
    min: Math.max(14, Math.floor(b * 0.5)),
    max: b,
    maxLines: 28,
    lineHeight: bodyLineHeight,
  });
}

async function waitForPaint() {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function waitForFontsReady() {
  if (!document.fonts || !document.fonts.ready) return;
  try {
    await document.fonts.ready;
  } catch {
    // Best-effort export stabilization.
  }
}

async function waitForExportStability() {
  await waitForFontsReady();
  await waitForPaint();
}

function updateStageHeight() {
  if (state.isExportMode) return;
  if (!el.cardStage) return;
  const debugPanel = document.querySelector(".debug-panel");
  const debugHeight = debugPanel ? debugPanel.offsetHeight : 0;
  const top = el.cardStage.getBoundingClientRect().top;
  const bottomPadding = 16;
  const available = Math.floor(window.innerHeight - top - debugHeight - bottomPadding);
  el.cardStage.style.height = `${Math.max(260, available)}px`;
}

function updateViewportScale() {
  if (!el.cardStage || !el.slideViewport) return;
  if (state.isExportMode) {
    el.slideViewport.style.width = `${CANVAS_WIDTH}px`;
    el.slideViewport.style.height = `${CANVAS_HEIGHT}px`;
    el.slideCard.style.transform = "none";
    return;
  }
  updateStageHeight();
  const availableWidth = Math.max(100, el.cardStage.clientWidth - 36);
  const availableHeight = Math.max(100, el.cardStage.clientHeight - 36);
  const scale = Math.min(availableWidth / CANVAS_WIDTH, availableHeight / CANVAS_HEIGHT);
  el.slideViewport.style.width = `${Math.floor(CANVAS_WIDTH * scale)}px`;
  el.slideViewport.style.height = `${Math.floor(CANVAS_HEIGHT * scale)}px`;
  el.slideCard.style.transform = `scale(${scale})`;
  debugLog(`viewport scale set: ${scale.toFixed(3)}`);
}

async function prepareForExport() {
  if (state.isExportMode) return;
  state.exportSnapshot = {
    stageHeight: el.cardStage ? el.cardStage.style.height : "",
    viewportWidth: el.slideViewport ? el.slideViewport.style.width : "",
    viewportHeight: el.slideViewport ? el.slideViewport.style.height : "",
    cardTransform: el.slideCard ? el.slideCard.style.transform : "",
  };
  state.isExportMode = true;
  if (el.cardStage) {
    el.cardStage.style.height = `${CANVAS_HEIGHT + 32}px`;
  }
  applyStyleEditorSettings({ persist: false });
  updateViewportScale();
  autoSizeSlideText();
  await waitForExportStability();
}

async function restoreAfterExport() {
  if (!state.isExportMode) return;
  const snapshot = state.exportSnapshot || {};
  state.isExportMode = false;
  state.exportSnapshot = null;
  if (el.cardStage) {
    el.cardStage.style.height = snapshot.stageHeight || "";
  }
  if (el.slideViewport) {
    el.slideViewport.style.width = snapshot.viewportWidth || "";
    el.slideViewport.style.height = snapshot.viewportHeight || "";
  }
  if (el.slideCard) {
    el.slideCard.style.transform = snapshot.cardTransform || "";
  }
  applyStyleEditorSettings({ persist: false });
  updateViewportScale();
  autoSizeSlideText();
  await waitForExportStability();
}

function updateVoiceOptions() {
  el.voiceSelect.innerHTML = "";
  state.voices.forEach((voice) => {
    const option = document.createElement("option");
    option.value = voice;
    option.textContent = voice;
    if (state.settings && voice === state.settings.voice) option.selected = true;
    el.voiceSelect.appendChild(option);
  });
}

function fontStack(name) {
  if (name === "Sora") return '"Sora", Inter, system-ui, sans-serif';
  return 'Inter, "SF Pro Display", system-ui, sans-serif';
}

function collectStyleEditorValues() {
  return {
    headlineFont: el.styleHeadlineFont.value,
    subFont: el.styleSubFont.value,
    bodyFont: el.styleBodyFont.value,
    headlineColor: el.styleHeadlineColor.value,
    subColor: el.styleSubColor.value,
    bodyColor: el.styleBodyColor.value,
    bodyIndent: Number(el.styleBodyIndent.value),
    yesNoIcons: el.styleYesNoIcons.value,
    yesIconColor: el.styleYesIconColor.value,
    noIconColor: el.styleNoIconColor.value,
    headerColor: el.styleHeaderColor.value,
    headlineSize: Number(el.styleHeadlineSize.value),
    subSize: Number(el.styleSubSize.value),
    bodySize: Number(el.styleBodySize.value),
    bodyLineHeight: Number(el.styleBodyLineHeight.value),
    headerSize: Number(el.styleHeaderSize.value),
    logoSize: Number(el.styleLogoSize.value),
    ctaSize: Number(el.styleCtaSize.value),
    spacing: Number(el.styleSpacing.value),
    bgStart: el.styleBgStart.value,
    bgMid: el.styleBgMid.value,
    bgEnd: el.styleBgEnd.value,
  };
}

function scheduleStylePersistence() {
  if (!styleControlsInitialized || !hasElectronBridge()) return;
  if (stylePersistTimer) clearTimeout(stylePersistTimer);
  stylePersistTimer = setTimeout(async () => {
    try {
      await saveSettings({ styleSettings: collectStyleEditorValues() });
      debugLog("Style settings persisted.");
    } catch (error) {
      debugLog(`Failed to persist style settings: ${error.message || error}`);
    }
  }, 250);
}

function applyStyleEditorSettings(options = {}) {
  const { persist = true } = options;
  const root = document.documentElement.style;
  root.setProperty("--headline-font", fontStack(el.styleHeadlineFont.value));
  root.setProperty("--sub-font", fontStack(el.styleSubFont.value));
  root.setProperty("--body-font", fontStack(el.styleBodyFont.value));
  root.setProperty("--headline-color", el.styleHeadlineColor.value);
  root.setProperty("--sub-color", el.styleSubColor.value);
  root.setProperty("--body-color", el.styleBodyColor.value);
  root.setProperty("--body-indent", `${el.styleBodyIndent.value}px`);
  root.setProperty("--yes-icon-color", el.styleYesIconColor.value);
  root.setProperty("--no-icon-color", el.styleNoIconColor.value);
  root.setProperty("--pill-color", el.styleHeaderColor.value);
  root.setProperty("--headline-size", `${el.styleHeadlineSize.value}px`);
  root.setProperty("--sub-size", `${el.styleSubSize.value}px`);
  root.setProperty("--body-size", `${el.styleBodySize.value}px`);
  root.setProperty("--body-line-height", (Number(el.styleBodyLineHeight.value) / 100).toFixed(2));
  root.setProperty("--pill-size", `${el.styleHeaderSize.value}px`);
  root.setProperty("--logo-size", `${el.styleLogoSize.value}px`);
  root.setProperty("--cta-size", `${el.styleCtaSize.value}px`);
  root.setProperty("--spacing-scale", (Number(el.styleSpacing.value) / 100).toFixed(2));
  root.setProperty("--bg-deep", el.styleBgStart.value);
  root.setProperty("--bg-mid", el.styleBgMid.value);
  root.setProperty("--bg-soft", el.styleBgEnd.value);
  const currentSlide = getCurrentSlide();
  renderRichBlock(
    el.headlineText,
    currentSlide ? currentSlide.headline || "" : "Paste content and click Parse Slides",
    "Paste content and click Parse Slides"
  );
  renderRichBlock(el.subHeadlineText, currentSlide ? currentSlide.subHeadline || "" : "Sub-headline appears here", "");
  renderBodyContent(currentSlide ? currentSlide.body || "" : "Body text appears here.");
  autoSizeSlideText();
  updateViewportScale();
  if (persist) {
    scheduleStylePersistence();
  }
}

function setStyleEditorValues(values) {
  const next = { ...styleDefaults, ...(values || {}) };
  el.styleHeadlineFont.value = next.headlineFont;
  el.styleSubFont.value = next.subFont;
  el.styleBodyFont.value = next.bodyFont;
  el.styleHeadlineColor.value = next.headlineColor;
  el.styleSubColor.value = next.subColor;
  el.styleBodyColor.value = next.bodyColor;
  el.styleBodyIndent.value = String(next.bodyIndent);
  el.styleYesNoIcons.value = next.yesNoIcons;
  el.styleYesIconColor.value = next.yesIconColor;
  el.styleNoIconColor.value = next.noIconColor;
  el.styleCtaSize.value = String(next.ctaSize);
  el.styleHeaderColor.value = next.headerColor;
  el.styleHeadlineSize.value = String(next.headlineSize);
  el.styleSubSize.value = String(next.subSize);
  el.styleBodySize.value = String(next.bodySize);
  el.styleBodyLineHeight.value = String(next.bodyLineHeight);
  el.styleHeaderSize.value = String(next.headerSize);
  el.styleLogoSize.value = String(next.logoSize);
  el.styleSpacing.value = String(next.spacing);
  el.styleBgStart.value = next.bgStart;
  el.styleBgMid.value = next.bgMid;
  el.styleBgEnd.value = next.bgEnd;
  applyStyleEditorSettings();
}

async function saveSettings(next) {
  if (!hasElectronBridge()) return;
  state.settings = await window.slideMaker.saveSettings(next);
  renderLogo();
}

function parseFromTextarea() {
  debugLog(`parseFromTextarea called. inputLength=${el.inputText.value.length}`);
  if (!parseSlidesFn) {
    setStatus("Parser failed to load. Restart the app.", true);
    return;
  }
  const { slides, diagnostics } = parseSlidesFn(el.inputText.value);
  state.slides = slides;
  state.diagnostics = diagnostics;
  renderSlide(0);
  syncActionButtonState();
  setDiagnostics(diagnostics);

  if (!slides.length) {
    setStatus("No valid slides found. Check input format.", true);
    return;
  }

  const slideErrors = slides
    .map((slide, idx) => (slide.errors.length ? `Slide ${idx + 1}: ${slide.errors.join(", ")}` : ""))
    .filter(Boolean);
  setDiagnostics([...diagnostics, ...slideErrors]);
  setStatus(`Parsed ${slides.length} slide(s).`);
}

async function handleLoadFile() {
  debugLog("handleLoadFile click");
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  const result = await window.slideMaker.openTextFile();
  if (!result || result.canceled) return;
  el.inputText.value = result.content;
  parseFromTextarea();
}

async function handleChooseLogo() {
  debugLog("handleChooseLogo click");
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  const result = await window.slideMaker.chooseLogoFile();
  if (!result || result.canceled) return;
  await saveSettings({ logoPath: result.filePath });
  setStatus("Logo updated.");
}

async function handleExportCurrent() {
  debugLog("handleExportCurrent click");
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  const slide = getCurrentSlide();
  if (!slide) {
    setStatus("Parse slides before exporting.", true);
    return;
  }
  const result = await window.slideExport.exportCurrentSlide({
    cardNode: el.slideCard,
    slideTitle: slide.slide,
    saveCurrentPng: window.slideMaker.saveCurrentPng,
  });
  if (result?.canceled) return;
  setStatus(`Exported: ${result.filePath}`);
}

async function handleExportAll() {
  debugLog("handleExportAll click");
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  if (!state.slides.length) {
    setStatus("Parse slides before exporting.", true);
    return;
  }
  const priorIndex = state.currentIndex;
  const result = await window.slideExport.exportAllSlides({
    slides: state.slides,
    cardNode: el.slideCard,
    renderSlide,
    chooseExportFolder: window.slideMaker.chooseExportFolder,
    savePngToFolder: window.slideMaker.savePngToFolder,
  });
  renderSlide(priorIndex);
  if (result?.canceled) return;
  setStatus(`Exported ${result.count} PNG(s) to ${result.folderPath}`);
}

async function handlePlayScript() {
  debugLog("handlePlayScript click");
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  const slide = getCurrentSlide();
  if (!slide) {
    setStatus("Parse slides before voice playback.", true);
    return;
  }
  if (!state.settings || !state.settings.apiKey) {
    el.settingsDialog.showModal();
    setStatus("Set your OpenAI API key first.", true);
    return;
  }

  try {
    await saveSettings({ voice: el.voiceSelect.value });
    const result = await window.slideMaker.synthesizeSpeech({
      voice: el.voiceSelect.value,
      script: slide.script,
    });
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    const audioUrl = `file:///${result.audioPath.replace(/\\/g, "/")}`;
    state.audioUrl = audioUrl;
    el.audioPlayer.src = audioUrl;
    el.audioPlayer.hidden = false;
    await el.audioPlayer.play();
    setStatus("Playing script.");
  } catch (error) {
    setStatus(error.message || "Failed to play script.", true);
  }
}

function stopAudioPlayback() {
  el.audioPlayer.pause();
  el.audioPlayer.currentTime = 0;
}

function createDelay(ms, token) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (token) {
        token.timer = null;
      }
      resolve();
    }, ms);
    if (token) {
      token.timer = timer;
    }
  });
}

function waitForAudioEnd(player, token) {
  return new Promise((resolve, reject) => {
    const onEnded = () => cleanup(resolve);
    const onError = () => cleanup(() => reject(new Error("Audio playback failed.")));
    const onAbort = () => cleanup(() => reject(new Error("Audio playback aborted.")));
    const cleanup = (next) => {
      player.removeEventListener("ended", onEnded);
      player.removeEventListener("error", onError);
      player.removeEventListener("abort", onAbort);
      if (token && token.audioReject === reject) {
        token.audioReject = null;
      }
      next();
    };
    player.addEventListener("ended", onEnded);
    player.addEventListener("error", onError);
    player.addEventListener("abort", onAbort);
    if (token) {
      token.audioReject = reject;
    }
  });
}

function syncActionButtonState() {
  const hasSlides = state.slides.length > 0;
  const busyPlayback = state.isPlayingSlides;
  const busyExport = state.isExportingMp4;
  el.playSlidesButton.disabled = !hasSlides || busyPlayback || busyExport;
  el.stopSlidesButton.disabled = !busyPlayback;
  el.exportCurrentMp4Button.disabled = !hasSlides || busyPlayback || busyExport;
  el.exportAllMp4Button.disabled = !hasSlides || busyPlayback || busyExport;
}

function stopSlideshow(silent = false) {
  if (!state.slidePlayToken) {
    state.isPlayingSlides = false;
    syncActionButtonState();
    if (!silent) setStatus("Slideshow stopped.");
    return;
  }
  const token = state.slidePlayToken;
  token.cancelled = true;
  if (token.timer) {
    clearTimeout(token.timer);
    token.timer = null;
  }
  if (token.audioReject) {
    token.audioReject(new Error("Slideshow stopped."));
    token.audioReject = null;
  }
  stopAudioPlayback();
  state.slidePlayToken = null;
  state.isPlayingSlides = false;
  syncActionButtonState();
  if (!silent) setStatus("Slideshow stopped.");
}

async function prepareAudioForSlide(slide) {
  if (!slide || !slide.script || !slide.script.trim()) {
    throw new Error("Slide script is required for autoplay and MP4 export.");
  }
  await saveSettings({ voice: el.voiceSelect.value });
  const result = await window.slideMaker.synthesizeSpeech({
    voice: el.voiceSelect.value,
    script: slide.script,
  });
  if (!result || !result.audioPath) {
    throw new Error("Failed to synthesize narration audio.");
  }
  return result.audioPath;
}

async function playSlideNarration(audioPath, token) {
  if (state.audioUrl) {
    URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = "";
  }
  const audioUrl = `file:///${audioPath.replace(/\\/g, "/")}`;
  state.audioUrl = audioUrl;
  el.audioPlayer.src = audioUrl;
  el.audioPlayer.hidden = false;
  await el.audioPlayer.play();
  await waitForAudioEnd(el.audioPlayer, token);
}

async function handlePlaySlides() {
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  if (!state.slides.length) {
    setStatus("Parse slides before slideshow playback.", true);
    return;
  }
  if (!state.settings?.apiKey) {
    setStatus("Set your OpenAI API key first.", true);
    el.settingsDialog.showModal();
    return;
  }
  if (state.isPlayingSlides || state.isExportingMp4) return;

  state.isPlayingSlides = true;
  const token = { cancelled: false, timer: null, audioReject: null };
  state.slidePlayToken = token;
  syncActionButtonState();

  try {
    for (let i = state.currentIndex; i < state.slides.length; i += 1) {
      if (token.cancelled) break;
      renderSlide(i);
      setStatus(`Playing slide ${i + 1} of ${state.slides.length}...`);
      const slide = state.slides[i];
      const audioPath = await prepareAudioForSlide(slide);
      await createDelay(1000, token);
      if (token.cancelled) break;
      await playSlideNarration(audioPath, token);
      if (token.cancelled) break;
      await createDelay(1000, token);
      if (token.cancelled) break;
    }
    if (!token.cancelled) {
      setStatus("Slideshow finished.");
    }
  } catch (error) {
    if (!token.cancelled) {
      setStatus(error.message || "Slideshow failed.", true);
    }
  } finally {
    if (state.slidePlayToken === token) {
      state.slidePlayToken = null;
    }
    state.isPlayingSlides = false;
    syncActionButtonState();
  }
}

async function captureMoviePayloadForSlide(slideIndex) {
  renderSlide(slideIndex);
  const slide = state.slides[slideIndex];
  const dataUrl = await window.slideExport.captureCurrentSlidePng({ cardNode: el.slideCard });
  const audioPath = await prepareAudioForSlide(slide);
  const safeName = sanitizeName(slide.slide, `slide_${slideIndex + 1}`);
  return {
    dataUrl,
    audioPath,
    safeName,
  };
}

async function handleExportCurrentMp4() {
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  if (!state.slides.length) {
    setStatus("Parse slides before exporting MP4.", true);
    return;
  }
  if (!state.settings?.apiKey) {
    setStatus("Set your OpenAI API key first.", true);
    el.settingsDialog.showModal();
    return;
  }
  if (state.isPlayingSlides || state.isExportingMp4) return;
  state.isExportingMp4 = true;
  syncActionButtonState();
  try {
    const payload = await captureMoviePayloadForSlide(state.currentIndex);
    const result = await window.slideMaker.saveCurrentMp4({
      dataUrl: payload.dataUrl,
      audioPath: payload.audioPath,
      suggestedName: `${payload.safeName}.mp4`,
    });
    if (!result?.canceled) {
      setStatus(`Exported MP4: ${result.filePath}`);
    }
  } catch (error) {
    setStatus(error.message || "Failed to export current MP4.", true);
  } finally {
    state.isExportingMp4 = false;
    syncActionButtonState();
  }
}

async function handleExportAllMp4() {
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  if (!state.slides.length) {
    setStatus("Parse slides before exporting MP4.", true);
    return;
  }
  if (!state.settings?.apiKey) {
    setStatus("Set your OpenAI API key first.", true);
    el.settingsDialog.showModal();
    return;
  }
  if (state.isPlayingSlides || state.isExportingMp4) return;
  state.isExportingMp4 = true;
  syncActionButtonState();
  const priorIndex = state.currentIndex;
  try {
    const folderResult = await window.slideMaker.chooseMovieFolder();
    if (!folderResult || folderResult.canceled) return;
    let count = 0;
    for (let i = 0; i < state.slides.length; i += 1) {
      setStatus(`Exporting MP4 ${i + 1} of ${state.slides.length}...`);
      const payload = await captureMoviePayloadForSlide(i);
      await window.slideMaker.saveMp4ToFolder({
        folderPath: folderResult.folderPath,
        fileName: `${String(i + 1).padStart(2, "0")}_${payload.safeName}.mp4`,
        dataUrl: payload.dataUrl,
        audioPath: payload.audioPath,
      });
      count += 1;
    }
    setStatus(`Exported ${count} MP4(s) to ${folderResult.folderPath}`);
  } catch (error) {
    setStatus(error.message || "Failed to export all MP4 files.", true);
  } finally {
    renderSlide(priorIndex);
    state.isExportingMp4 = false;
    syncActionButtonState();
  }
}

function handleStopAudio() {
  debugLog("handleStopAudio click");
  stopAudioPlayback();
  setStatus("Audio stopped.");
}

function openSettingsDialog() {
  debugLog("openSettingsDialog click");
  el.apiKeyInput.value = state.settings?.apiKey || "";
  el.settingsDialog.showModal();
}

async function init() {
  debugLog("init start");
  if (!hasRuntimeApis()) return;
  state.settings = { apiKey: "", voice: "alloy", logoPath: "" };
  state.voices = ["alloy", "ash", "coral", "echo", "fable", "onyx", "nova", "sage", "shimmer"];

  if (hasElectronBridge()) {
    debugLog("Electron bridge detected");
    state.settings = await window.slideMaker.getSettings();
    state.voices = await window.slideMaker.getVoices();
  } else {
    debugLog("Electron bridge NOT detected");
  }

  updateVoiceOptions();
  setStyleEditorValues(state.settings.styleSettings);
  styleControlsInitialized = true;
  renderLogo();
  renderSlide();
  updateViewportScale();
  setDiagnostics([]);
  syncActionButtonState();
  if (hasElectronBridge() && !state.settings.apiKey) {
    setStatus("Add your OpenAI API key in API Settings to enable voiceover.");
  } else {
    setStatus("Ready.");
  }
  debugLog("init complete");
}

el.parseButton.addEventListener("click", parseFromTextarea);
el.loadFileButton.addEventListener("click", handleLoadFile);
el.logoButton.addEventListener("click", handleChooseLogo);
el.settingsButton.addEventListener("click", () => {
  if (!hasRuntimeApis() || !hasElectronBridge()) return;
  openSettingsDialog();
});
el.prevButton.addEventListener("click", () => renderSlide(state.currentIndex - 1));
el.nextButton.addEventListener("click", () => renderSlide(state.currentIndex + 1));
el.exportCurrentButton.addEventListener("click", handleExportCurrent);
el.exportAllButton.addEventListener("click", handleExportAll);
el.playSlidesButton.addEventListener("click", handlePlaySlides);
el.stopSlidesButton.addEventListener("click", () => stopSlideshow());
el.exportCurrentMp4Button.addEventListener("click", handleExportCurrentMp4);
el.exportAllMp4Button.addEventListener("click", handleExportAllMp4);
el.playScriptButton.addEventListener("click", handlePlayScript);
el.stopScriptButton.addEventListener("click", handleStopAudio);
el.saveSettings.addEventListener("click", async (event) => {
  event.preventDefault();
  if (!hasElectronBridge()) return;
  const apiKey = el.apiKeyInput.value.trim();
  await saveSettings({ apiKey, voice: el.voiceSelect.value || state.settings.voice });
  el.settingsDialog.close();
  setStatus("Settings saved.");
});
el.cancelSettings.addEventListener("click", (event) => {
  event.preventDefault();
  el.settingsDialog.close();
});

[
  el.styleHeadlineFont,
  el.styleHeadlineColor,
  el.styleHeadlineSize,
  el.styleSubFont,
  el.styleSubColor,
  el.styleSubSize,
  el.styleBodyFont,
  el.styleBodyColor,
  el.styleBodySize,
  el.styleBodyLineHeight,
  el.styleBodyIndent,
  el.styleYesNoIcons,
  el.styleYesIconColor,
  el.styleNoIconColor,
  el.styleLogoSize,
  el.styleCtaSize,
  el.styleHeaderSize,
  el.styleHeaderColor,
  el.styleSpacing,
  el.styleBgStart,
  el.styleBgMid,
  el.styleBgEnd,
].forEach((input) => {
  input.addEventListener("input", applyStyleEditorSettings);
});

el.resetStylesButton.addEventListener("click", () => {
  setStyleEditorValues(styleDefaults);
  setStatus("Style settings reset.");
});

window.addEventListener("resize", () => {
  updateStageHeight();
  updateViewportScale();
  autoSizeSlideText();
});

window.addEventListener("error", (event) => {
  debugLog(`window error: ${event.message}`);
  setStatus(`Runtime error: ${event.message}`, true);
});

window.addEventListener("unhandledrejection", (event) => {
  const message = event.reason && event.reason.message ? event.reason.message : String(event.reason);
  debugLog(`unhandled rejection: ${message}`);
  setStatus(`Unhandled error: ${message}`, true);
});

window.slideRenderMode = {
  prepareForExport,
  restoreAfterExport,
  waitForExportStability,
};

init().catch((error) => setStatus(error && error.message ? error.message : "Initialization failed.", true));
