const htmlToImage = window.htmlToImage;
const EXPORT_WIDTH = 1080;
const EXPORT_HEIGHT = 1920;

async function nextPaint() {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function waitForFontsReady() {
  if (!document.fonts || !document.fonts.ready) return;
  try {
    await document.fonts.ready;
  } catch {
    // Continue with best-effort capture.
  }
}

async function waitForCaptureStability() {
  await waitForFontsReady();
  await nextPaint();
}

async function withCanonicalExportRender(run) {
  const hooks = window.slideRenderMode;
  if (!hooks || typeof hooks.prepareForExport !== "function") {
    return run();
  }
  await hooks.prepareForExport();
  try {
    if (typeof hooks.waitForExportStability === "function") {
      await hooks.waitForExportStability();
    } else {
      await waitForCaptureStability();
    }
    return await run();
  } finally {
    await hooks.restoreAfterExport();
  }
}

async function captureCardNode(node) {
  await waitForCaptureStability();
  return htmlToImage.toPng(node, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#0B1220",
    canvasWidth: EXPORT_WIDTH,
    canvasHeight: EXPORT_HEIGHT,
    width: EXPORT_WIDTH,
    height: EXPORT_HEIGHT,
    style: {
      transform: "none",
      transformOrigin: "top left",
      width: `${EXPORT_WIDTH}px`,
      height: `${EXPORT_HEIGHT}px`,
    },
  });
}

async function captureCurrentSlidePng({ cardNode }) {
  return withCanonicalExportRender(() => captureCardNode(cardNode));
}

async function exportCurrentSlide({ cardNode, slideTitle, saveCurrentPng }) {
  const dataUrl = await captureCurrentSlidePng({ cardNode });
  const safeName = (slideTitle || "slide").replace(/[^a-z0-9-_]/gi, "_");
  return saveCurrentPng({
    dataUrl,
    suggestedName: `${safeName}.png`,
  });
}

async function exportAllSlides({
  slides,
  cardNode,
  renderSlide,
  chooseExportFolder,
  savePngToFolder,
}) {
  const folderResult = await chooseExportFolder();
  if (!folderResult || folderResult.canceled) return { canceled: true, count: 0 };

  const exported = await withCanonicalExportRender(async () => {
    let count = 0;
    for (let i = 0; i < slides.length; i += 1) {
      renderSlide(i);
      await waitForCaptureStability();
      const dataUrl = await captureCardNode(cardNode);
      const rawName = slides[i].slide || `slide_${i + 1}`;
      const safeName = rawName.replace(/[^a-z0-9-_]/gi, "_");
      await savePngToFolder({
        folderPath: folderResult.folderPath,
        fileName: `${String(i + 1).padStart(2, "0")}_${safeName}.png`,
        dataUrl,
      });
      count += 1;
    }
    return count;
  });

  return { canceled: false, count: exported, folderPath: folderResult.folderPath };
}

window.slideExport = {
  captureCurrentSlidePng,
  exportCurrentSlide,
  exportAllSlides,
};
