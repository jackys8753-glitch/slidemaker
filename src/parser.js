const FIELD_NAMES = ["slide", "headline", "sub-headline", "body", "cta", "script"];

function normalizeFieldName(rawName) {
  return rawName.trim().toLowerCase().replace(/[_\s]+/g, "-");
}

function createSlide() {
  return {
    slide: "",
    headline: "",
    subHeadline: "",
    body: "",
    cta: "",
    script: "",
    errors: [],
  };
}

function applyField(slide, field, value, append = false) {
  const nextValue = append ? `${slide[field]}\n${value}`.trim() : value.trim();
  slide[field] = nextValue;
}

function finalizeSlide(slide, index) {
  const result = { ...slide };
  if (!result.slide) result.slide = `Slide ${index + 1}`;
  if (!result.headline) result.errors.push("Missing Headline");
  if (!result.body) result.errors.push("Missing Body");
  return result;
}

function parseSlides(input) {
  const diagnostics = [];
  const slides = [];
  const text = (input || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  let current = null;
  let currentField = "";

  const ensureCurrent = () => {
    if (!current) current = createSlide();
    return current;
  };

  const pushCurrent = () => {
    if (!current) return;
    const hasAnyContent = ["slide", "headline", "subHeadline", "body", "cta", "script"].some(
      (field) => Boolean(current[field] && current[field].trim())
    );
    if (!hasAnyContent) {
      current = null;
      return;
    }
    slides.push(finalizeSlide(current, slides.length));
    current = null;
    currentField = "";
  };

  lines.forEach((line, lineIndex) => {
    const trimmedLine = line.trim();
    const slideMarkerMatch = trimmedLine.match(/^slide(?:\s*[:#-]\s*|\s+)(.*)$/i);
    if (slideMarkerMatch) {
      const value = (slideMarkerMatch[1] || "").trim();
      pushCurrent();
      ensureCurrent().slide = value || `Slide ${slides.length + 1}`;
      currentField = "";
      return;
    }

    const fieldMatch = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (fieldMatch) {
      const rawName = normalizeFieldName(fieldMatch[1]);
      const value = fieldMatch[2] || "";

      if (rawName === "slide") {
        pushCurrent();
        ensureCurrent().slide = value.trim();
        currentField = "";
        return;
      }

      if (!FIELD_NAMES.includes(rawName)) {
        diagnostics.push(`Line ${lineIndex + 1}: Unknown field "${fieldMatch[1]}"`);
        return;
      }

      const currentSlide = ensureCurrent();
      if (rawName === "headline") currentSlide.headline = value.trim();
      if (rawName === "sub-headline") currentSlide.subHeadline = value.trim();
      if (rawName === "body") currentSlide.body = value.trim();
      if (rawName === "cta") currentSlide.cta = value.trim();
      if (rawName === "script") currentSlide.script = value.trim();
      currentField = rawName;
      return;
    }

    if (!line.trim()) {
      if (currentField === "body" || currentField === "script") {
        const currentSlide = ensureCurrent();
        const field = currentField === "body" ? "body" : "script";
        applyField(currentSlide, field, "", true);
      } else {
        currentField = "";
      }
      return;
    }

    if (currentField === "body" || currentField === "script") {
      const currentSlide = ensureCurrent();
      const field = currentField === "body" ? "body" : "script";
      applyField(currentSlide, field, line, true);
      return;
    }

    diagnostics.push(`Line ${lineIndex + 1}: Unrecognized text "${line}"`);
  });

  pushCurrent();
  return { slides, diagnostics };
}

window.slideParser = {
  parseSlides,
};
