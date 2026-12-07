const SCOPES = "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";
const NUTRI_MAP = { A: 100, B: 75, C: 50, D: 25, E: 0 };
const NUTRI_RANK = { A: 5, B: 4, C: 3, D: 2, E: 1 };
const MAX_PHOTO_BYTES = 200 * 1024; // 200 KB

const CORE_COLUMNS = [
  { key: "nutri", label: "Nutri" },
  { key: "yuka", label: "Yuka" },
  { key: "off", label: "OFF" },
  { key: "epi", label: "Epi Score" },
  { key: "healthScore", label: "Health Score" },
  { key: "weeklyGrams", label: "Weekly Qty (g)" },
  { key: "impact", label: "Dietary Impact" }
];

// Matches columns B..J of the Lookup tab (per 100g)
const NUTRIENT_COLUMNS = [
  { key: "fiber", label: "Fiber (/100g)", inputId: "nFiber" },
  { key: "protein", label: "Protein (/100g)", inputId: "nProtein" },
  { key: "potassium", label: "Potassium (/100g)", inputId: "nPotassium" },
  { key: "magnesium", label: "Magnesium (/100g)", inputId: "nMagnesium" },
  { key: "calcium", label: "Calcium (/100g)", inputId: "nCalcium" },
  { key: "iron", label: "Iron (/100g)", inputId: "nIron" },
  { key: "vitC", label: "Vitamin C (/100g)", inputId: "nVitC" },
  { key: "vitA", label: "Vitamin A (/100g)", inputId: "nVitA" },
  { key: "vitB12", label: "Vitamin B12 (/100g)", inputId: "nVitB12" }
];

// Matches columns K..P of the Lookup tab (per 100g)
const ENERGY_COLUMNS = [
  { key: "calories", label: "Calories (/100g)", inputId: "gCalories" },
  { key: "totalFat", label: "Total Fat (/100g)", inputId: "gTotalFat" },
  { key: "satFat", label: "Sat. Fat (/100g)", inputId: "gSatFat" },
  { key: "carbs", label: "Carbs (/100g)", inputId: "gCarbs" },
  { key: "sugars", label: "Sugars (/100g)", inputId: "gSugars" },
  { key: "sodium", label: "Sodium (/100g)", inputId: "gSalt" }
];

const ALL_COLUMN_DEFS = [...CORE_COLUMNS, ...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS];

// Weekly targets for Nutrient Completeness (9 adequacy nutrients)
const WEEKLY_NUTRIENT_TARGETS = [
  { key: "fiber", target: 175 },
  { key: "protein", target: 392 },
  { key: "potassium", target: 24500 },
  { key: "magnesium", target: 2450 },
  { key: "calcium", target: 7000 },
  { key: "iron", target: 77 },
  { key: "vitC", target: 700 },
  { key: "vitA", target: 5250 },
  { key: "vitB12", target: 28 }
];

// Weekly reference limits for Guardrail Score (6 energy/limit nutrients)
const WEEKLY_GUARDRAIL_LIMITS = [
  { key: "calories", limit: 14000 },
  { key: "totalFat", limit: 490 },
  { key: "satFat", limit: 154 },
  { key: "carbs", limit: 1820 },
  { key: "sugars", limit: 630 },
  { key: "sodium", limit: 14000 }
];

const COLS_STORAGE_KEY = "fht_visible_columns";
const NUTRIENTS_GROUP_KEY = "fht_show_nutrients";
const ENERGY_GROUP_KEY = "fht_show_energy";
const PHOTOS_STORAGE_KEY = "fht_product_photos";
const TOP_METRIC_STORAGE_KEY = "fht_top_metric";
const TOP_SORT_DIR_STORAGE_KEY = "fht_top_sort_dir";

let tokenClient = null;
let accessToken = null;
let foods = [];
let lookupByName = {};
let lookupLoaded = false;
let lookupRowCount = 1;
let headerMap = {};
let html5QrCode = null;
let currentSortField = "healthScore";
let isSyncingScroll = false;
let selectedFoodName = null;
let detailPhotoIndex = 0;
let currentDetailPhotos = [];
let productPhotos = loadProductPhotos();
let topMetric = localStorage.getItem(TOP_METRIC_STORAGE_KEY) || "impact";
let topSortDir = localStorage.getItem(TOP_SORT_DIR_STORAGE_KEY) === "asc" ? "asc" : "desc";
let openDashboardPanels = {
  coverage: false,
  guardrail: false
};
let sheetCoverageRatios = null;
let sheetGuardrailAdherence = null;
let resolvedDriveFolderId = "";
let resolvedDriveFolderSource = "";
const driveGalleryCache = {};

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function normKey(str) {
  return String(str || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function slugifyFoodName(name) {
  return String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function looksLikeDriveId(value) {
  return /^[a-zA-Z0-9_-]{20,}$/.test(String(value || "").trim()) && !/\s/.test(value);
}

function extractDriveFileIdFromUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  const dMatch = raw.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (dMatch && dMatch[1]) return dMatch[1];
  const idMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) return idMatch[1];
  return "";
}

function parseNum(val) {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/,/g, "").replace("%", "").trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parsePercentOrNumber(val) {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val === "number") {
    return Number.isFinite(val) ? (val > 0 && val <= 2 ? val * 100 : val) : null;
  }
  const str = String(val).trim();
  const hasPct = str.includes("%");
  const num = parseFloat(str.replace("%", "").replace(/,/g, "").trim());
  if (!Number.isFinite(num)) return null;
  if (!hasPct && num > 0 && num <= 2) return num * 100;
  return num;
}

// Custom 5-tier color scale: <50 purple | 50-75 red | 75-99 orange | 100-110 blue | 110+ green
function getBandColorClass(rawValue) {
  const v = Number(rawValue);
  if (!Number.isFinite(v)) return "";
  if (v < 50) return "band-purple";
  if (v < 75) return "band-red";
  if (v < 100) return "band-orange";
  if (v <= 110) return "band-blue";
  return "band-green";
}

function loadProductPhotos() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PHOTOS_STORAGE_KEY));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveProductPhotos() {
  localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(productPhotos));
}

function normalizeImageUrl(raw) {
  const url = String(raw || "").trim();
  if (!url) return "";
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch && fileMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;
  }
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (url.includes("drive.google.com") && idMatch && idMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${idMatch[1]}`;
  }
  return url;
}

// --- Image Downsizing (<= 200 KB) ---
function loadImageElementFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err || new Error("Could not decode image."));
    };
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Image compression failed."));
      },
      "image/jpeg",
      quality
    );
  });
}

async function downsizeImageToMaxBytes(file, maxBytes = MAX_PHOTO_BYTES) {
  if (file.size <= maxBytes && file.type === "image/jpeg") {
    return file;
  }

  const img = await loadImageElementFromFile(file);
  const origWidth = img.naturalWidth || img.width || 1200;
  const origHeight = img.naturalHeight || img.height || 1200;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  const dimensionSteps = [1600, 1280, 1024, 800, 640, 480];
  const qualities = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25];

  let bestBlob = null;

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / origWidth, maxDim / origHeight);
    const targetW = Math.max(1, Math.round(origWidth * scale));
    const targetH = Math.max(1, Math.round(origHeight * scale));

    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const blob = await canvasToJpegBlob(canvas, q);
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
      }
      if (blob.size <= maxBytes) {
        return blob;
      }
    }
  }

  if (bestBlob && bestBlob.size <= maxBytes) {
    return bestBlob;
  }

  throw new Error(`Could not compress "${file.name}" below ${Math.round(maxBytes / 1024)} KB.`);
}

// --- Enlarged Photo Pop-Up Lightbox ---
function syncPhotoLightboxView() {
  const modal = document.getElementById("photoLightboxModal");
  const imgEl = document.getElementById("photoLightboxImg");
  const captionEl = document.getElementById("photoLightboxCaption");
  const counterEl = document.getElementById("photoLightboxCounter");
  const prevBtn = document.getElementById("lightboxPrevBtn");
  const nextBtn = document.getElementById("lightboxNextBtn");

  if (!modal || !imgEl || modal.classList.contains("hidden")) return;

  if (!currentDetailPhotos.length) {
    closePhotoLightbox();
    return;
  }

  if (detailPhotoIndex < 0 || detailPhotoIndex >= currentDetailPhotos.length) {
    detailPhotoIndex = 0;
  }

  const activePhoto = currentDetailPhotos[detailPhotoIndex];
  const hasMultiple = currentDetailPhotos.length > 1;

  imgEl.src = activePhoto.url;
  imgEl.alt = activePhoto.name;
  if (captionEl) captionEl.textContent = activePhoto.name;
  if (counterEl) counterEl.textContent = `${detailPhotoIndex + 1} / ${currentDetailPhotos.length}`;

  prevBtn?.classList.toggle("hidden", !hasMultiple);
  nextBtn?.classList.toggle("hidden", !hasMultiple);
}

function openPhotoLightbox(startIndex = detailPhotoIndex) {
  if (!currentDetailPhotos.length) return;
  detailPhotoIndex = Math.max(0, Math.min(startIndex, currentDetailPhotos.length - 1));
  const modal = document.getElementById("photoLightboxModal");
  if (!modal) return;
  modal.classList.remove("hidden");
  syncPhotoLightboxView();
}

function closePhotoLightbox() {
  const modal = document.getElementById("photoLightboxModal");
  const imgEl = document.getElementById("photoLightboxImg");
  if (modal) modal.classList.add("hidden");
  if (imgEl) imgEl.src = "";
}

function stepPhotoLightbox(delta) {
  if (currentDetailPhotos.length <= 1) return;
  detailPhotoIndex = (detailPhotoIndex + delta + currentDetailPhotos.length) % currentDetailPhotos.length;
  syncPhotoLightboxView();
  renderDetailPanel();
}

document.getElementById("closeLightboxBtn")?.addEventListener("click", closePhotoLightbox);

document.getElementById("photoLightboxModal")?.addEventListener("click", (e) => {
  if (e.target.id === "photoLightboxModal") {
    closePhotoLightbox();
  }
});

document.getElementById("lightboxPrevBtn")?.addEventListener("click", () => stepPhotoLightbox(-1));
document.getElementById("lightboxNextBtn")?.addEventListener("click", () => stepPhotoLightbox(1));

document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("photoLightboxModal");
  if (!modal || modal.classList.contains("hidden")) return;
  if (e.key === "Escape") closePhotoLightbox();
  else if (e.key === "ArrowLeft") stepPhotoLightbox(-1);
  else if (e.key === "ArrowRight") stepPhotoLightbox(1);
});

// --- Top Scrollbar Sync ---
function syncTopScrollBar() {
  const wrap = document.getElementById("foodList");
  const topBar = document.getElementById("topScrollBar");
  const topInner = document.getElementById("topScrollInner");
  if (!wrap || !topBar || !topInner) return;

  const table = wrap.querySelector(".food-table");
  if (!table || wrap.offsetParent === null) {
    topBar.classList.add("hidden");
    return;
  }

  const maxScroll = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  if (maxScroll <= 2) {
    topBar.classList.add("hidden");
    wrap.scrollLeft = 0;
    return;
  }

  topBar.classList.remove("hidden");
  topInner.style.width = `${wrap.scrollWidth}px`;

  isSyncingScroll = true;
  topBar.scrollLeft = wrap.scrollLeft;
  isSyncingScroll = false;
}

function initScrollSyncListeners() {
  const wrap = document.getElementById("foodList");
  const topBar = document.getElementById("topScrollBar");
  if (!wrap || !topBar) return;

  wrap.addEventListener("scroll", () => {
    if (isSyncingScroll) return;
    isSyncingScroll = true;
    topBar.scrollLeft = wrap.scrollLeft;
    isSyncingScroll = false;
  });

  topBar.addEventListener("scroll", () => {
    if (isSyncingScroll) return;
    isSyncingScroll = true;
    wrap.scrollLeft = topBar.scrollLeft;
    isSyncingScroll = false;
  });

  window.addEventListener("resize", () => {
    requestAnimationFrame(syncTopScrollBar);
  });
}

// --- Settings & Column Visibility Persistence ---
const getSettings = () => ({
  clientId: localStorage.getItem("fht_client_id") || "",
  sheetId: localStorage.getItem("fht_sheet_id") || "1X6ZyKBCrsx6eM8zWT15s_CDtFV4zZMlzCXpUoSsB54c",
  sheetName: localStorage.getItem("fht_sheet_name") || "Overall",
  driveFolderId: localStorage.getItem("fht_drive_folder_id") || ""
});

function getCoreVisibleColumns() {
  try {
    const saved = JSON.parse(localStorage.getItem(COLS_STORAGE_KEY));
    if (Array.isArray(saved)) {
      return CORE_COLUMNS.filter(c => saved.includes(c.key)).map(c => c.key);
    }
  } catch (_) {}
  return CORE_COLUMNS.map(c => c.key);
}

function saveCoreVisibleColumns(cols) {
  localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(cols));
}

function isNutrientsGroupEnabled() {
  return localStorage.getItem(NUTRIENTS_GROUP_KEY) === "true";
}

function isEnergyGroupEnabled() {
  return localStorage.getItem(ENERGY_GROUP_KEY) === "true";
}

function getActiveColumns() {
  const cols = getCoreVisibleColumns()
    .map(key => ALL_COLUMN_DEFS.find(c => c.key === key))
    .filter(Boolean);
  if (isNutrientsGroupEnabled()) cols.push(...NUTRIENT_COLUMNS);
  if (isEnergyGroupEnabled()) cols.push(...ENERGY_COLUMNS);
  return cols;
}

function resolveSortField(activeCols) {
  if (currentSortField === "name") return "name";
  const isVisible = activeCols.some(c => c.key === currentSortField);
  if (!isVisible) {
    currentSortField = activeCols.some(c => c.key === "healthScore")
      ? "healthScore"
      : (activeCols[0]?.key || "name");
  }
  return currentSortField;
}

function syncColumnControls() {
  const activeCore = new Set(getCoreVisibleColumns());
  document.querySelectorAll('#columnToggles input[type="checkbox"]').forEach((cb) => {
    cb.checked = activeCore.has(cb.dataset.col);
  });
  const nutCb = document.getElementById("toggleNutrientsGroup");
  const engCb = document.getElementById("toggleEnergyGroup");
  if (nutCb) nutCb.checked = isNutrientsGroupEnabled();
  if (engCb) engCb.checked = isEnergyGroupEnabled();
}

function syncTopMetricUI() {
  const sel = document.getElementById("topMetricSelect");
  if (sel) {
    sel.value = topMetric === "healthScore" ? "healthScore" : "impact";
  }
  const dirBtn = document.getElementById("topSortDirBtn");
  if (dirBtn) {
    dirBtn.dataset.dir = topSortDir;
    dirBtn.textContent = topSortDir === "asc" ? "↑ Asc" : "↓ Desc";
  }
}

document.getElementById("topMetricSelect")?.addEventListener("change", (e) => {
  topMetric = e.currentTarget.value === "healthScore" ? "healthScore" : "impact";
  localStorage.setItem(TOP_METRIC_STORAGE_KEY, topMetric);
  renderApp();
});

document.getElementById("topSortDirBtn")?.addEventListener("click", () => {
  topSortDir = topSortDir === "desc" ? "asc" : "desc";
  localStorage.setItem(TOP_SORT_DIR_STORAGE_KEY, topSortDir);
  renderApp();
});

function loadSettingsUI() {
  const s = getSettings();
  const clientIdEl = document.getElementById("clientIdInput");
  const sheetIdEl = document.getElementById("sheetIdInput");
  const sheetNameEl = document.getElementById("sheetNameInput");
  const driveFolderEl = document.getElementById("driveFolderInput");
  if (clientIdEl) clientIdEl.value = s.clientId;
  if (sheetIdEl) sheetIdEl.value = s.sheetId;
  if (sheetNameEl) sheetNameEl.value = s.sheetName;
  if (driveFolderEl) driveFolderEl.value = s.driveFolderId;

  if (!s.clientId) {
    document.getElementById("settingsPanel")?.classList.remove("hidden");
  }
}

document.getElementById("settingsToggleBtn")?.addEventListener("click", () => {
  document.getElementById("settingsPanel")?.classList.toggle("hidden");
});

document.getElementById("saveSettingsBtn")?.addEventListener("click", async () => {
  const prevSettings = getSettings();
  const prevFolderPath = String(prevSettings.driveFolderId || "").trim();
  const prevResolvedFolderId = resolvedDriveFolderId;

  const nextClientId = document.getElementById("clientIdInput").value.trim();
  const nextSheetId = document.getElementById("sheetIdInput").value.trim();
  const nextSheetName = document.getElementById("sheetNameInput").value.trim() || "Overall";
  const nextFolderPath = document.getElementById("driveFolderInput").value.trim();

  localStorage.setItem("fht_client_id", nextClientId);
  localStorage.setItem("fht_sheet_id", nextSheetId);
  localStorage.setItem("fht_sheet_name", nextSheetName);
  localStorage.setItem("fht_drive_folder_id", nextFolderPath);

  resolvedDriveFolderId = "";
  resolvedDriveFolderSource = "";
  Object.keys(driveGalleryCache).forEach(k => delete driveGalleryCache[k]);
  document.getElementById("settingsPanel")?.classList.add("hidden");

  if (!accessToken) {
    initGoogleAuth();
    requestToken();
    return;
  }

  const pathChanged = prevFolderPath !== nextFolderPath;
  if (pathChanged) {
    try {
      setStatus("Resolving new photo folder path...");
      const sourceId = prevResolvedFolderId || (prevFolderPath ? await resolvePathFromRoot(prevFolderPath, false) : "");
      const targetId = await resolveDriveFolderId(true, Boolean(nextFolderPath));
      if (targetId && sourceId !== targetId) {
        setStatus("Copying existing pictures to new folder...");
        const copied = await copyDriveFolderPhotos(sourceId, targetId);
        setStatus(`Copied ${copied} picture(s) to ${nextFolderPath || "Drive root"}`);
      }
    } catch (_) {}
  }

  lookupLoaded = false;
  await fetchSheetData();
  if (selectedFoodName) {
    await renderDetailPanel();
  }
});

// --- Google OAuth ---
function initGoogleAuth() {
  const { clientId } = getSettings();
  if (!clientId || !window.google) return;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) {
        setStatus("Auth error: " + resp.error);
        return;
      }
      accessToken = resp.access_token;
      setText("authBtn", "Connected ✓");
      setStatus("Synced with Google Sheets");
      fetchSheetData();
    }
  });
}

function requestToken(promptType = "") {
  const { clientId } = getSettings();
  if (!clientId) {
    document.getElementById("settingsPanel")?.classList.remove("hidden");
    alert("Please enter your Google OAuth Client ID first.");
    return;
  }
  if (!tokenClient) initGoogleAuth();
  tokenClient.requestAccessToken({ prompt: promptType });
}

document.getElementById("authBtn")?.addEventListener("click", () => requestToken(""));
document.getElementById("refreshBtn")?.addEventListener("click", () => {
  lookupLoaded = false;
  fetchSheetData();
});

function setStatus(msg) {
  setText("syncStatus", msg);
}

// --- Scoring & Dashboard Equations ---
function computeHealthScore(nutriGrade, yuka, off, epi) {
  const nutriNum = NUTRI_MAP[(nutriGrade || "C").toUpperCase()] ?? 50;
  return (nutriNum + Number(yuka || 0) + Number(off || 0) + Number(epi || 50)) / 4;
}

function computeDashboardIndicators(foodList, lookupMap) {
  if (!foodList || !foodList.length) {
    return {
      servingsPerDay: null,
      foodQualityScore: null,
      nutrientCompleteness: null,
      guardrailScore: null,
      overallHealthScore: null
    };
  }

  const totalWeeklyGrams = foodList.reduce((sum, f) => sum + (Number(f.weeklyGrams) || 0), 0);
  const servingGrams = 211;
  const servingsPerDay = totalWeeklyGrams / (servingGrams * 7);

  const weightedHealthSum = foodList.reduce(
    (sum, f) => sum + (Number(f.healthScore) || 0) * (Number(f.weeklyGrams) || 0),
    0
  );
  const simpleHealthAvg =
    foodList.reduce((sum, f) => sum + (Number(f.healthScore) || 0), 0) / foodList.length;
  const foodQualityScore =
    totalWeeklyGrams > 0 ? weightedHealthSum / totalWeeklyGrams : simpleHealthAvg;

  const weeklyTotals = {};
  for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
    weeklyTotals[col.key] = 0;
  }

  for (const f of foodList) {
    const wGrams = Number(f.weeklyGrams) || 0;
    if (wGrams <= 0) continue;
    const lookup = lookupMap[normKey(f.name)];
    if (!lookup) continue;

    for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
      const per100g = lookup[col.key];
      if (typeof per100g === "number" && Number.isFinite(per100g)) {
        weeklyTotals[col.key] += (per100g * wGrams) / 100;
      }
    }
  }

  const cappedRatios = WEEKLY_NUTRIENT_TARGETS.map(({ key, target }) => {
    const total = weeklyTotals[key] || 0;
    return Math.min(1, target > 0 ? total / target : 0);
  });
  const positiveRatios = cappedRatios.filter(r => r > 0);
  const nutrientCompleteness =
    positiveRatios.length === WEEKLY_NUTRIENT_TARGETS.length
      ? Math.pow(
          positiveRatios.reduce((prod, r) => prod * r, 1),
          1 / WEEKLY_NUTRIENT_TARGETS.length
        ) * 100
      : (cappedRatios.reduce((sum, r) => sum + r, 0) / WEEKLY_NUTRIENT_TARGETS.length) * 100;

  const adherenceScores = WEEKLY_GUARDRAIL_LIMITS.map(({ key, limit }) => {
    const total = weeklyTotals[key] || 0;
    if (total <= 0) return 100;
    return 100 * Math.min(1, limit / total);
  });
  const guardrailScore =
    adherenceScores.reduce((sum, s) => sum + s, 0) / adherenceScores.length;

  const overallHealthScore =
    0.25 * foodQualityScore + 0.40 * nutrientCompleteness + 0.35 * guardrailScore;

  return {
    servingsPerDay,
    foodQualityScore,
    nutrientCompleteness,
    guardrailScore,
    overallHealthScore
  };
}

// --- Coverage Ratio & Guardrail Adherence Breakdowns ---
async function fetchNutrientAndGuardrailBreakdowns() {
  if (!accessToken) return;
  const { sheetId } = getSettings();

  try {
    const nutUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Nutrients")}!A1:K6?valueRenderOption=UNFORMATTED_VALUE`;
    const nutRes = await fetch(nutUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    const nutData = await nutRes.json();
    if (!nutData.error && Array.isArray(nutData.values)) {
      const covRow = nutData.values.find(r => normKey(r?.[0]).includes("coverage ratio") && !normKey(r?.[0]).includes("capped"));
      if (covRow) {
        const keys = ["fiber", "protein", "potassium", "magnesium", "calcium", "iron", "vitC", "vitA", "vitB12"];
        const parsed = {};
        keys.forEach((k, idx) => {
          const pct = parsePercentOrNumber(covRow[idx + 2]);
          if (pct !== null) parsed[k] = pct;
        });
        if (Object.keys(parsed).length) sheetCoverageRatios = parsed;
      }
    }
  } catch (_) {}

  try {
    const grUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Guardrails")}!A1:H6?valueRenderOption=UNFORMATTED_VALUE`;
    const grRes = await fetch(grUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    const grData = await grRes.json();
    if (!grData.error && Array.isArray(grData.values)) {
      const adhRow = grData.values.find(r => normKey(r?.[0]).includes("adherence"));
      if (adhRow) {
        const keys = ["calories", "totalFat", "satFat", "carbs", "sugars", "sodium"];
        const parsed = {};
        keys.forEach((k, idx) => {
          const score = parseNum(adhRow[idx + 2]);
          if (score !== null) parsed[k] = score;
        });
        if (Object.keys(parsed).length) sheetGuardrailAdherence = parsed;
      }
    }
  } catch (_) {}
}

function computeBreakdowns(foodList, lookupMap) {
  const weeklyTotals = {};
  for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
    weeklyTotals[col.key] = 0;
  }

  for (const f of foodList || []) {
    const wGrams = Number(f.weeklyGrams) || 0;
    if (wGrams <= 0) continue;
    const lookup = lookupMap[normKey(f.name)];
    if (!lookup) continue;
    for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
      const per100g = lookup[col.key];
      if (typeof per100g === "number" && Number.isFinite(per100g)) {
        weeklyTotals[col.key] += (per100g * wGrams) / 100;
      }
    }
  }

  const nutrientLabels = {
    fiber: "Fiber",
    protein: "Protein",
    potassium: "Potassium",
    magnesium: "Magnesium",
    calcium: "Calcium",
    iron: "Iron",
    vitC: "Vitamin C",
    vitA: "Vitamin A",
    vitB12: "Vitamin B12"
  };

  const coverageItems = WEEKLY_NUTRIENT_TARGETS.map(({ key, target }) => {
    const total = weeklyTotals[key] || 0;
    const computedRatio = target > 0 ? (total / target) * 100 : 0;
    const ratio = sheetCoverageRatios && sheetCoverageRatios[key] !== undefined
      ? sheetCoverageRatios[key]
      : computedRatio;
    return {
      key,
      label: nutrientLabels[key] || key,
      total,
      target,
      ratio
    };
  });

  const guardrailLabels = {
    calories: "Calories",
    totalFat: "Total Fat",
    satFat: "Saturated Fat",
    carbs: "Carbohydrates",
    sugars: "Sugars",
    sodium: "Sodium"
  };

  const guardrailItems = WEEKLY_GUARDRAIL_LIMITS.map(({ key, limit }) => {
    const total = weeklyTotals[key] || 0;
    const computedScore = total <= 0 ? 100 : 100 * Math.min(1, limit / total);
    const adherence = sheetGuardrailAdherence && sheetGuardrailAdherence[key] !== undefined
      ? sheetGuardrailAdherence[key]
      : computedScore;
    return {
      key,
      label: guardrailLabels[key] || key,
      total,
      limit,
      adherence
    };
  });

  return { coverageItems, guardrailItems };
}

function renderBreakdownPanels() {
  const covPanel = document.getElementById("coverageRatioPanel");
  const grPanel = document.getElementById("guardrailAdherencePanel");
  const covCard = document.getElementById("nutrientKpiCard");
  const grCard = document.getElementById("guardrailKpiCard");

  if (!covPanel || !grPanel) return;

  const showCoverage = Boolean(openDashboardPanels.coverage);
  const showGuardrail = Boolean(openDashboardPanels.guardrail);

  covPanel.classList.toggle("hidden", !showCoverage);
  grPanel.classList.toggle("hidden", !showGuardrail);

  if (covCard) {
    covCard.classList.toggle("is-active", showCoverage);
    covCard.setAttribute("aria-expanded", String(showCoverage));
  }
  if (grCard) {
    grCard.classList.toggle("is-active", showGuardrail);
    grCard.setAttribute("aria-expanded", String(showGuardrail));
  }

  if (!showCoverage && !showGuardrail) return;

  const { coverageItems, guardrailItems } = computeBreakdowns(foods, lookupByName);

  const covListEl = document.getElementById("coverageRatioList");
  if (covListEl && showCoverage) {
    covListEl.innerHTML = coverageItems.map((item) => {
      const cls = getBandColorClass(item.ratio);
      return `
        <div class="breakdown-item ${cls}">
          <div>
            <div class="breakdown-title">${escapeHtml(item.label)}</div>
            <div class="breakdown-sub">${formatMetricVal(item.total)} / ${formatMetricVal(item.target)} wk</div>
          </div>
          <span class="badge breakdown-metric ${cls}">${item.ratio.toFixed(1)}%</span>
        </div>
      `;
    }).join("");
  }

  const grListEl = document.getElementById("guardrailAdherenceList");
  if (grListEl && showGuardrail) {
    grListEl.innerHTML = guardrailItems.map((item) => {
      const cls = getBandColorClass(item.adherence);
      return `
        <div class="breakdown-item ${cls}">
          <div>
            <div class="breakdown-title">${escapeHtml(item.label)}</div>
            <div class="breakdown-sub">${formatMetricVal(item.total)} / ${formatMetricVal(item.limit)} limit</div>
          </div>
          <span class="badge breakdown-metric ${cls}">${item.adherence.toFixed(1)}</span>
        </div>
      `;
    }).join("");
  }
}

function toggleDashboardPanel(panelKey) {
  if (!(panelKey in openDashboardPanels)) return;
  openDashboardPanels[panelKey] = !openDashboardPanels[panelKey];
  renderBreakdownPanels();
}

document.getElementById("nutrientKpiCard")?.addEventListener("click", () => toggleDashboardPanel("coverage"));
document.getElementById("nutrientKpiCard")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleDashboardPanel("coverage");
  }
});

document.getElementById("guardrailKpiCard")?.addEventListener("click", () => toggleDashboardPanel("guardrail"));
document.getElementById("guardrailKpiCard")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleDashboardPanel("guardrail");
  }
});

document.querySelectorAll(".breakdown-close-btn").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const panelKey = btn.dataset.closePanel;
    if (panelKey && panelKey in openDashboardPanels) {
      openDashboardPanels[panelKey] = false;
      renderBreakdownPanels();
    }
  });
});

// --- Google Drive Root Path Resolution, Photo Search, Copy, Delete & Upload ---
async function findOrCreateChildFolder(folderName, parentId = "root", createIfMissing = false) {
  const escapedName = String(folderName).replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `mimeType = 'application/vnd.google-apps.folder' and name = '${escapedName}' and '${parentId}' in parents and trashed = false`
  );

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=10`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  const match = Array.isArray(data.files) ? data.files[0] : null;
  if (match?.id) return match.id;

  if (!createIfMissing) return "";

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId]
    })
  });
  const created = await createRes.json();
  return created?.id || "";
}

async function resolvePathFromRoot(pathInput, createIfMissing = false) {
  const segments = String(pathInput || "")
    .split("/")
    .map(s => s.trim())
    .filter(Boolean);

  if (!segments.length) return "";
  if (segments.length === 1 && looksLikeDriveId(segments[0])) {
    return segments[0];
  }
  if (!accessToken) return "";

  let currentParentId = "root";
  for (const segment of segments) {
    const nextId = await findOrCreateChildFolder(segment, currentParentId, createIfMissing);
    if (!nextId) return "";
    currentParentId = nextId;
  }
  return currentParentId;
}

async function resolveDriveFolderId(forceRefresh = false, createIfMissing = false) {
  const { driveFolderId: rawInput } = getSettings();
  const input = String(rawInput || "").trim();
  if (!input) {
    resolvedDriveFolderId = "";
    resolvedDriveFolderSource = "";
    return "";
  }

  if (!forceRefresh && !createIfMissing && resolvedDriveFolderSource === input && resolvedDriveFolderId) {
    return resolvedDriveFolderId;
  }

  const folderId = await resolvePathFromRoot(input, createIfMissing);
  if (folderId) {
    resolvedDriveFolderId = folderId;
    resolvedDriveFolderSource = input;
  }
  return folderId;
}

async function copyDriveFolderPhotos(sourceFolderId, targetFolderId) {
  if (!accessToken || !targetFolderId) return 0;

  const parentClause = sourceFolderId ? `'${sourceFolderId}' in parents and ` : "'root' in parents and ";
  const q = encodeURIComponent(
    `${parentClause}mimeType contains 'image/' and trashed = false`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  const files = Array.isArray(data.files) ? data.files : [];

  const targetRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${targetFolderId}' in parents and mimeType contains 'image/' and trashed = false`)}&fields=files(name)&pageSize=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const targetData = await targetRes.json();
  const existingNames = new Set(
    (Array.isArray(targetData.files) ? targetData.files : []).map(f => String(f.name || "").toLowerCase())
  );

  let copiedCount = 0;
  for (const file of files) {
    if (existingNames.has(String(file.name || "").toLowerCase())) continue;
    const copyRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/copy?fields=id`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: file.name,
          parents: [targetFolderId]
        })
      }
    );
    if (copyRes.ok) {
      copiedCount += 1;
      existingNames.add(String(file.name || "").toLowerCase());
    }
  }

  Object.keys(driveGalleryCache).forEach(k => delete driveGalleryCache[k]);
  return copiedCount;
}

async function deleteDriveFileById(fileId) {
  if (!fileId) return false;
  if (!accessToken) {
    requestToken("consent");
    throw new Error("Sign in with Google to delete files from Google Drive.");
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok && res.status !== 404) {
    let errMsg = "Failed to delete file from Google Drive.";
    try {
      const errData = await res.json();
      errMsg = errData.error?.message || errMsg;
    } catch (_) {}
    throw new Error(errMsg);
  }

  Object.keys(driveGalleryCache).forEach(k => delete driveGalleryCache[k]);
  return true;
}

async function fetchDrivePhotosForFood(foodName, forceRefresh = false) {
  const slug = slugifyFoodName(foodName);
  if (!slug || !accessToken) return [];

  const folderId = await resolveDriveFolderId(forceRefresh, false);
  const cacheKey = `${folderId || "root"}::${slug}`;
  if (!forceRefresh && driveGalleryCache[cacheKey]) {
    return driveGalleryCache[cacheKey];
  }

  const parentClause = folderId ? `'${folderId}' in parents and ` : "";
  const safePrefix = slug.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `${parentClause}mimeType contains 'image/' and name contains '${safePrefix}' and trashed = false`
  );

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&orderBy=name&pageSize=30`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  const files = Array.isArray(data.files) ? data.files : [];

  const matched = files
    .filter((f) => {
      const baseNoExt = String(f.name || "").toLowerCase().replace(/\.[^.]+$/, "");
      return baseNoExt === slug || baseNoExt.startsWith(`${slug}-`) || baseNoExt.startsWith(`${slug}_`);
    })
    .map((f) => ({
      id: f.id,
      name: f.name,
      url: `https://lh3.googleusercontent.com/d/${f.id}`
    }));

  driveGalleryCache[cacheKey] = matched;
  return matched;
}

async function uploadPhotoToGoogleDrive(file, productName) {
  if (!accessToken) {
    requestToken("consent");
    throw new Error("Sign in with Google to grant Drive access, then try again.");
  }

  const compressedBlob = await downsizeImageToMaxBytes(file, MAX_PHOTO_BYTES);
  const folderId = await resolveDriveFolderId(false, true);
  const safeSlug = slugifyFoodName(productName) || "food";
  const ext = "jpg";

  const existing = await fetchDrivePhotosForFood(productName, true);
  let nextNum = existing.length + 1;
  const usedNames = new Set(existing.map(item => String(item.name || "").toLowerCase()));
  let candidateName = `${safeSlug}-${nextNum}.${ext}`;
  while (usedNames.has(candidateName.toLowerCase())) {
    nextNum += 1;
    candidateName = `${safeSlug}-${nextNum}.${ext}`;
  }

  const uploadFileObj = new File([compressedBlob], candidateName, { type: "image/jpeg" });

  const metadata = { name: candidateName };
  if (folderId) metadata.parents = [folderId];

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", uploadFileObj);

  const uploadRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(uploadData.error?.message || "Drive upload failed.");
  }

  const fileId = uploadData.id;

  await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ role: "reader", type: "anyone" })
  });

  Object.keys(driveGalleryCache).forEach(k => delete driveGalleryCache[k]);
  return {
    url: `https://lh3.googleusercontent.com/d/${fileId}`,
    sizeKb: Math.max(1, Math.round(compressedBlob.size / 1024))
  };
}

// --- Google Sheets Read / Write ---
async function fetchLookupDataIfNeeded(force = false) {
  if (!accessToken) return;
  if (lookupLoaded && !force) return;

  const { sheetId } = getSettings();
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Lookup")}!A1:P250?valueRenderOption=UNFORMATTED_VALUE`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await res.json();
  if (data.error || !data.values || data.values.length < 1) {
    return;
  }

  lookupRowCount = data.values.length;
  const map = {};
  data.values.slice(1).forEach((row) => {
    const key = normKey(row[0]);
    if (!key) return;
    map[key] = {
      fiber: parseNum(row[1]),
      protein: parseNum(row[2]),
      potassium: parseNum(row[3]),
      magnesium: parseNum(row[4]),
      calcium: parseNum(row[5]),
      iron: parseNum(row[6]),
      vitC: parseNum(row[7]),
      vitA: parseNum(row[8]),
      vitB12: parseNum(row[9]),
      calories: parseNum(row[10]),
      totalFat: parseNum(row[11]),
      satFat: parseNum(row[12]),
      carbs: parseNum(row[13]),
      sugars: parseNum(row[14]),
      sodium: parseNum(row[15])
    };
  });

  lookupByName = map;
  lookupLoaded = true;
}

async function fetchSheetData() {
  if (!accessToken) return;
  const { sheetId, sheetName } = getSettings();
  setStatus("Loading sheet...");

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}!A1:P250?valueRenderOption=UNFORMATTED_VALUE`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await res.json();

  if (data.error) {
    if (res.status === 401) {
      accessToken = null;
      setText("authBtn", "Sign in with Google");
      setStatus("Session expired — click Sign in with Google");
    } else {
      setStatus("Sheet error: " + data.error.message);
    }
    return;
  }

  if (!data.values || data.values.length < 2) {
    setStatus("No rows found in " + sheetName);
    return;
  }

  const headers = data.values[0].map(h => String(h || "").trim().toLowerCase());
  headerMap = {
    name: headers.findIndex(h => h === "product name" || h.includes("product") || h === "food"),
    qtyLabel: headers.findIndex(h => h === "quantity"),
    grams: headers.findIndex(h => h.includes("grams")),
    freq: headers.findIndex(h => h.includes("freq")),
    weeklyQty: headers.findIndex(h => h === "weekly quantity"),
    nutri: headers.findIndex(h => h === "nutri" || h.includes("nutri")),
    yuka: headers.findIndex(h => h === "yuka" || h.includes("yuka")),
    off: headers.findIndex(h => h === "off" || h.includes("off")),
    epi: headers.findIndex(h => h.includes("epi")),
    score: headers.findIndex(h => h === "health score"),
    impact: headers.findIndex(h => h.includes("impact"))
  };

  foods = data.values.slice(1)
    .filter(row => row[headerMap.name >= 0 ? headerMap.name : 0])
    .map((row, idx) => {
      const name = String(row[headerMap.name >= 0 ? headerMap.name : 0] || "").trim();
      const qtyLabel = headerMap.qtyLabel >= 0 ? (row[headerMap.qtyLabel] || "") : "";
      const nutri = String(row[headerMap.nutri] || "C").toUpperCase();
      const yuka = parseNum(row[headerMap.yuka]) ?? 0;
      const off = parseNum(row[headerMap.off]) ?? 0;
      const epi = headerMap.epi >= 0 ? (parseNum(row[headerMap.epi]) ?? 50) : 50;
      const sheetScore = headerMap.score >= 0 ? parseNum(row[headerMap.score]) : null;
      const healthScore = sheetScore !== null ? sheetScore : computeHealthScore(nutri, yuka, off, epi);
      const grams = headerMap.grams >= 0 ? (parseNum(row[headerMap.grams]) ?? 0) : 0;
      const freq = headerMap.freq >= 0 ? (parseNum(row[headerMap.freq]) ?? 0) : 0;
      const weeklyGrams = headerMap.weeklyQty >= 0 && parseNum(row[headerMap.weeklyQty]) !== null
        ? parseNum(row[headerMap.weeklyQty])
        : grams * freq;
      const impact = headerMap.impact >= 0 ? (parseNum(row[headerMap.impact]) ?? 0) : 0;

      return { rowNumber: idx + 2, name, qtyLabel, nutri, yuka, off, epi, healthScore, grams, freq, weeklyGrams, impact };
    });

  await fetchLookupDataIfNeeded();
  await fetchNutrientAndGuardrailBreakdowns();

  setStatus(`Synced (${foods.length} items) • ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
  renderApp();
}

async function appendFoodRow(item) {
  if (!accessToken) {
    alert("Please sign in with Google first.");
    return;
  }
  const { sheetId, sheetName } = getSettings();
  const nextRow = foods.length + 2;
  const row = new Array(11).fill("");

  row[0] = item.name;
  row[1] = `${item.grams}g`;
  row[2] = item.grams;
  row[3] = item.freq;
  row[4] = `=C${nextRow}*D${nextRow}`;
  row[5] = item.nutri;
  row[6] = item.yuka;
  row[7] = item.off;
  row[8] = item.epi;
  row[9] = `=(IFS(TRIM(UPPER(F${nextRow}))="A",100,TRIM(UPPER(F${nextRow}))="B",75,TRIM(UPPER(F${nextRow}))="C",50,TRIM(UPPER(F${nextRow}))="D",25,TRIM(UPPER(F${nextRow}))="E",0)+G${nextRow}+H${nextRow}+I${nextRow})/4`;
  row[10] = `=(J${nextRow}-50)*(E${nextRow}/100)`;

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}!A${nextRow}:K${nextRow}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ values: [row] })
  });

  if (!res.ok) {
    const err = await res.json();
    alert("Failed to write to sheet: " + (err.error?.message || "Unknown error"));
    return;
  }

  const allMetricCols = [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS];
  const hasLookupData = allMetricCols.some(col => item.metrics?.[col.key] !== null && item.metrics?.[col.key] !== undefined);
  if (hasLookupData) {
    await fetchLookupDataIfNeeded();
    const lookupRow = [
      item.name,
      ...allMetricCols.map(col => item.metrics[col.key] ?? "")
    ];
    const targetLookupRow = Math.max(2, lookupRowCount + 1);
    const lookupUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Lookup")}!A${targetLookupRow}:P${targetLookupRow}?valueInputOption=USER_ENTERED`;
    await fetch(lookupUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ values: [lookupRow] })
    });
    lookupLoaded = false;
  }

  await fetchSheetData();
  switchTab("catalog");
}

// --- Product Detail Panel (Right Hand Side) ---
function openProductDetail(foodName) {
  if (selectedFoodName !== foodName) {
    detailPhotoIndex = 0;
  }
  selectedFoodName = foodName;
  renderDetailPanel();
  renderCatalog();
}

function closeProductDetail() {
  selectedFoodName = null;
  detailPhotoIndex = 0;
  currentDetailPhotos = [];
  closePhotoLightbox();
  document.getElementById("productDetailPanel")?.classList.add("hidden");
  document.getElementById("catalogLayout")?.classList.remove("has-detail");
  renderCatalog();
  requestAnimationFrame(syncTopScrollBar);
}

// Pure native per-100g food quality highlighting (independent of weekly intake)
function getDetailMetricTone(key, kind, rawValue) {
  const val = Number(rawValue);
  if (!Number.isFinite(val) || val <= 0) return "";

  if (kind === "nutrient") {
    const goodThresholds = {
      fiber: 6,        // g / 100g (high fiber)
      protein: 12,     // g / 100g (high protein)
      potassium: 300,  // mg / 100g (good source, e.g., banana ~358 mg)
      magnesium: 60,   // mg / 100g
      calcium: 120,    // mg / 100g (source of calcium, e.g., milk ~120 mg)
      iron: 2.5,       // mg / 100g
      vitC: 15,        // mg / 100g
      vitA: 50,        // µg (or sheet unit) / 100g
      vitB12: 0.5      // µg / 100g
    };
    const threshold = goodThresholds[key];
    return threshold !== undefined && val >= threshold ? "detail-row-good" : "";
  }

  if (kind === "guardrail") {
    const badThresholds = {
      calories: 300,   // kcal / 100g
      totalFat: 17.5,  // g / 100g (high fat)
      satFat: 5,       // g / 100g (high sat fat)
      carbs: 45,       // g / 100g
      sugars: 22.5,    // g / 100g (high sugars)
      sodium: 600      // mg / 100g (~1.5g salt / 100g)
    };
    const warnThresholds = {
      calories: 180,
      totalFat: 10,
      satFat: 2.5,
      carbs: 25,
      sugars: 10,
      sodium: 300
    };

    if (badThresholds[key] !== undefined && val >= badThresholds[key]) {
      return "detail-row-bad";
    }
    if (warnThresholds[key] !== undefined && val >= warnThresholds[key]) {
      return "detail-row-warn";
    }
    return "";
  }

  return "";
}

async function renderDetailPanel(statusMessage = "") {
  const panel = document.getElementById("productDetailPanel");
  const layout = document.getElementById("catalogLayout");
  if (!panel || !layout) return;

  const food = foods.find(f => f.name === selectedFoodName);
  if (!food) {
    panel.classList.add("hidden");
    layout.classList.remove("has-detail");
    return;
  }

  panel.classList.remove("hidden");
  layout.classList.add("has-detail");

  setText("detailProductName", food.name);
  setText("detailSubMeta", `Portion: ${food.grams || 0}g • Weekly: ${food.weeklyGrams || 0}g/wk`);

  const manualUrl = productPhotos[normKey(food.name)] || "";
  const urlInputEl = document.getElementById("detailPhotoUrlInput");
  if (urlInputEl) urlInputEl.value = manualUrl;
  setText("detailPhotoStatus", statusMessage);

  const galleryEl = document.getElementById("detailPhotoGallery");
  const placeholderEl = document.getElementById("detailPhotoPlaceholder");

  const photos = [];
  if (manualUrl) {
    photos.push({
      id: extractDriveFileIdFromUrl(manualUrl),
      name: "Saved photo",
      url: manualUrl,
      isSavedManual: true
    });
  }

  if (accessToken) {
    try {
      const driveMatches = await fetchDrivePhotosForFood(food.name);
      for (const item of driveMatches) {
        if (!photos.some(p => p.url === item.url)) {
          photos.push({ ...item, isSavedManual: false });
        }
      }
    } catch (_) {}
  }

  currentDetailPhotos = photos;

  if (galleryEl && placeholderEl) {
    if (photos.length > 0) {
      if (detailPhotoIndex < 0 || detailPhotoIndex >= photos.length) {
        detailPhotoIndex = 0;
      }
      const activePhoto = photos[detailPhotoIndex];
      const hasMultiple = photos.length > 1;

      const thumbsHtml = hasMultiple
        ? `<div class="detail-thumb-strip">${photos.map((p, idx) => `
            <button type="button" class="detail-mini-thumb-btn ${idx === detailPhotoIndex ? "active" : ""}" data-photo-idx="${idx}" title="${escapeHtml(p.name)}">
              <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.name)}" />
            </button>
          `).join("")}</div>`
        : "";

      galleryEl.innerHTML = `
        <div class="detail-carousel-stage">
          ${hasMultiple ? `<button type="button" id="prevPhotoBtn" class="detail-nav-btn detail-nav-prev" title="Previous photo">‹</button>` : ""}
          <img src="${escapeHtml(activePhoto.url)}" alt="${escapeHtml(activePhoto.name)}" class="detail-photo-main" title="Double-click to enlarge" />
          ${hasMultiple ? `<button type="button" id="nextPhotoBtn" class="detail-nav-btn detail-nav-next" title="Next photo">›</button>` : ""}
        </div>
        <div class="detail-carousel-bar">
          <span class="detail-photo-caption" title="${escapeHtml(activePhoto.name)}">${escapeHtml(activePhoto.name)}</span>
          <span class="detail-photo-counter">${detailPhotoIndex + 1} / ${photos.length}</span>
        </div>
        ${thumbsHtml}
      `;
      galleryEl.classList.remove("hidden");
      placeholderEl.classList.add("hidden");

      document.getElementById("prevPhotoBtn")?.addEventListener("click", () => {
        detailPhotoIndex = (detailPhotoIndex - 1 + photos.length) % photos.length;
        renderDetailPanel();
      });

      document.getElementById("nextPhotoBtn")?.addEventListener("click", () => {
        detailPhotoIndex = (detailPhotoIndex + 1) % photos.length;
        renderDetailPanel();
      });

      galleryEl.querySelector(".detail-photo-main")?.addEventListener("dblclick", () => {
        openPhotoLightbox(detailPhotoIndex);
      });

      galleryEl.querySelectorAll(".detail-mini-thumb-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          detailPhotoIndex = Number(btn.dataset.photoIdx) || 0;
          renderDetailPanel();
        });
      });
    } else {
      detailPhotoIndex = 0;
      galleryEl.innerHTML = "";
      galleryEl.classList.add("hidden");
      placeholderEl.classList.remove("hidden");
    }
  }

  syncPhotoLightboxView();

  const lookup = lookupByName[normKey(food.name)] || {};
  const infoRows = [
    { label: "Nutri-Score", val: food.nutri, rowClass: "" },
    { label: "Yuka Score", val: food.yuka, rowClass: "" },
    { label: "Open Food Facts", val: food.off, rowClass: "" },
    { label: "Epi Score", val: food.epi, rowClass: "" },
    { label: "Health Score", val: Number(food.healthScore).toFixed(1), rowClass: "" },
    { label: "Dietary Impact", val: Number(food.impact).toFixed(1), rowClass: "" },
    { label: "Portion (g)", val: formatMetricVal(food.grams), rowClass: "" },
    { label: "Frequency (/wk)", val: formatMetricVal(food.freq), rowClass: "" },
    { label: "Weekly Qty (g)", val: formatMetricVal(food.weeklyGrams), rowClass: "" },
    ...NUTRIENT_COLUMNS.map(c => ({
      label: c.label,
      val: formatMetricVal(lookup[c.key]),
      rowClass: getDetailMetricTone(c.key, "nutrient", lookup[c.key])
    })),
    ...ENERGY_COLUMNS.map(c => ({
      label: c.label,
      val: formatMetricVal(lookup[c.key]),
      rowClass: getDetailMetricTone(c.key, "guardrail", lookup[c.key])
    }))
  ];

  const tableWrap = document.getElementById("detailInfoTableWrap");
  if (tableWrap) {
    tableWrap.innerHTML = `
      <table class="detail-info-table">
        <tbody>
          ${infoRows.map(({ label, val, rowClass }) => `
            <tr class="${rowClass}">
              <th>${escapeHtml(label)}</th>
              <td><strong>${escapeHtml(String(val))}</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  requestAnimationFrame(syncTopScrollBar);
}

document.getElementById("closeDetailBtn")?.addEventListener("click", closeProductDetail);

document.getElementById("savePhotoUrlBtn")?.addEventListener("click", () => {
  if (!selectedFoodName) return;
  const rawVal = document.getElementById("detailPhotoUrlInput").value.trim();
  const normalized = normalizeImageUrl(rawVal);
  const key = normKey(selectedFoodName);

  if (normalized) {
    productPhotos[key] = normalized;
  } else {
    delete productPhotos[key];
  }
  saveProductPhotos();
  renderDetailPanel(normalized ? "Photo saved." : "Photo cleared.");
  renderCatalog();
});

document.getElementById("removePhotoBtn")?.addEventListener("click", async () => {
  if (!selectedFoodName) return;
  const foodKey = normKey(selectedFoodName);
  const activePhoto = currentDetailPhotos[detailPhotoIndex] || null;

  if (!activePhoto && !productPhotos[foodKey]) {
    setText("detailPhotoStatus", "No picture to remove.");
    return;
  }

  try {
    if (activePhoto?.id) {
      const ok = confirm(`Delete "${activePhoto.name}" from Google Drive?`);
      if (!ok) return;
      setText("detailPhotoStatus", "Deleting picture from Google Drive...");
      await deleteDriveFileById(activePhoto.id);
    }

    if (activePhoto?.isSavedManual || !activePhoto?.id) {
      delete productPhotos[foodKey];
      saveProductPhotos();
    } else if (productPhotos[foodKey] && extractDriveFileIdFromUrl(productPhotos[foodKey]) === activePhoto.id) {
      delete productPhotos[foodKey];
      saveProductPhotos();
    }

    if (detailPhotoIndex > 0 && detailPhotoIndex >= currentDetailPhotos.length - 1) {
      detailPhotoIndex -= 1;
    }

    await renderDetailPanel("Picture removed.");
    renderCatalog();
  } catch (err) {
    setText("detailPhotoStatus", err.message || "Could not remove picture.");
  }
});

document.getElementById("removeAllPhotosBtn")?.addEventListener("click", async () => {
  if (!selectedFoodName) return;
  const targetName = selectedFoodName;
  const foodKey = normKey(targetName);

  let driveMatches = [];
  if (accessToken) {
    try {
      driveMatches = await fetchDrivePhotosForFood(targetName, true);
    } catch (_) {}
  }

  const hasManual = Boolean(productPhotos[foodKey]);
  if (!driveMatches.length && !hasManual) {
    setText("detailPhotoStatus", "No pictures to remove.");
    return;
  }

  const totalCount = driveMatches.length + (hasManual ? 1 : 0);
  const ok = confirm(`Remove all ${totalCount} picture(s) for "${targetName}"? Files in Google Drive will be permanently deleted.`);
  if (!ok) return;

  try {
    setText("detailPhotoStatus", "Removing all pictures...");
    for (const item of driveMatches) {
      if (item.id) {
        await deleteDriveFileById(item.id);
      }
    }
    delete productPhotos[foodKey];
    saveProductPhotos();
    detailPhotoIndex = 0;

    await renderDetailPanel("All pictures removed.");
    renderCatalog();
  } catch (err) {
    setText("detailPhotoStatus", err.message || "Could not remove all pictures.");
  }
});

document.getElementById("detailPhotoFileInput")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file || !selectedFoodName) return;

  const targetName = selectedFoodName;
  setText("detailPhotoStatus", "Downsizing (≤200 KB) and uploading to Google Drive...");

  try {
    const { url: directUrl, sizeKb } = await uploadPhotoToGoogleDrive(file, targetName);
    productPhotos[normKey(targetName)] = directUrl;
    saveProductPhotos();
    await renderDetailPanel(`Uploaded (${sizeKb} KB) to Google Drive and linked!`);
    renderCatalog();
  } catch (err) {
    setText("detailPhotoStatus", err.message || "Could not upload to Google Drive.");
  } finally {
    e.target.value = "";
  }
});

// --- Sorting & Filtering ---
function getActiveFilterDetails() {
  const details = {};

  const nutriEl = document.getElementById("filterNutri");
  if (nutriEl && nutriEl.value !== "ALL") {
    details.nutri = `= ${nutriEl.value}`;
  }

  const numericDefs = [
    { key: "yuka", opId: "opYuka", valId: "valYuka" },
    { key: "off", opId: "opOff", valId: "valOff" },
    { key: "epi", opId: "opEpi", valId: "valEpi" },
    { key: "healthScore", opId: "opHealth", valId: "valHealth" },
    { key: "impact", opId: "opImpact", valId: "valImpact" }
  ];

  numericDefs.forEach(({ key, opId, valId }) => {
    const opEl = document.getElementById(opId);
    const valEl = document.getElementById(valId);
    if (!opEl || !valEl) return;
    const op = opEl.value;
    const rawVal = valEl.value;
    if (op !== "any" && rawVal !== "" && !Number.isNaN(parseFloat(rawVal))) {
      const symbol = op === "gte" ? "≥" : "≤";
      details[key] = `${symbol} ${parseFloat(rawVal)}`;
    }
  });

  return details;
}

function updateFilterIndicators(filterDetails) {
  const indicatorMap = [
    { key: "nutri", badgeId: "badgeNutri" },
    { key: "yuka", badgeId: "badgeYuka" },
    { key: "off", badgeId: "badgeOff" },
    { key: "epi", badgeId: "badgeEpi" },
    { key: "healthScore", badgeId: "badgeHealth" },
    { key: "impact", badgeId: "badgeImpact" }
  ];

  indicatorMap.forEach(({ key, badgeId }) => {
    const detail = filterDetails[key];
    const badge = document.getElementById(badgeId);
    const row = document.querySelector(`.filter-row[data-filter-col="${key}"]`);
    if (detail) {
      if (badge) {
        badge.textContent = detail;
        badge.classList.remove("hidden");
      }
      if (row) row.classList.add("is-filtered");
    } else {
      if (badge) badge.classList.add("hidden");
      if (row) row.classList.remove("is-filtered");
    }
  });
}

function getFoodMetricValue(food, field) {
  if (field === "name") return food.name.toLowerCase();
  if (field in food) return food[field];
  const lookup = lookupByName[normKey(food.name)];
  return lookup ? (lookup[field] ?? -Infinity) : -Infinity;
}

function matchesNumericFilter(value, opId, valId) {
  const opEl = document.getElementById(opId);
  const valEl = document.getElementById(valId);
  if (!opEl || !valEl) return true;
  const op = opEl.value;
  const rawVal = valEl.value;
  if (op === "any" || rawVal === "") return true;
  const threshold = parseFloat(rawVal);
  if (isNaN(threshold)) return true;

  if (op === "gte") return value >= threshold;
  if (op === "lte") return value <= threshold;
  return true;
}

function compareFoods(a, b, field, dir) {
  let diff = 0;
  if (field === "name") {
    diff = a.name.localeCompare(b.name);
  } else if (field === "nutri") {
    diff = (NUTRI_RANK[a.nutri] || 0) - (NUTRI_RANK[b.nutri] || 0);
  } else {
    diff = (Number(getFoodMetricValue(a, field)) || 0) - (Number(getFoodMetricValue(b, field)) || 0);
  }
  if (diff === 0) return a.name.localeCompare(b.name);
  return dir === "asc" ? diff : -diff;
}

// --- Rendering ---
function scoreBadgeClass(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n < 50) return "badge-low";
  if (n < 70) return "badge-mid";
  if (n < 90) return "badge-blue";
  return "badge-green";
}

function kpiTierClass(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "tier-muted";
  if (n < 50) return "tier-low";
  if (n < 70) return "tier-mid";
  if (n < 90) return "tier-blue";
  return "tier-green";
}

function servingsTierClass(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "tier-muted";
  return n < 5 ? "tier-low" : "tier-green";
}

function setKpiValue(id, value, formattedText, tierClass = null) {
  const el = document.getElementById(id);
  if (!el) return;

  el.classList.remove("tier-green", "tier-blue", "tier-mid", "tier-low", "tier-muted");

  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    el.textContent = "—";
    if (tierClass !== null) el.classList.add("tier-muted");
    return;
  }

  el.textContent = formattedText;
  if (tierClass) {
    el.classList.add(tierClass);
  }
}

function formatMetricVal(val) {
  if (val === null || val === undefined) return "—";
  const n = Number(val);
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function renderColumnCell(food, colKey, isSortedCol, isFilteredCol) {
  const classes = [];
  if (isSortedCol) classes.push("sorted-col-cell");
  if (isFilteredCol) classes.push("filtered-col-cell");
  const cls = classes.length ? ` class="${classes.join(" ")}"` : "";

  if (colKey === "nutri") return `<td${cls}><strong>${escapeHtml(food.nutri)}</strong></td>`;
  if (colKey === "yuka") return `<td${cls}>${food.yuka}</td>`;
  if (colKey === "off") return `<td${cls}>${food.off}</td>`;
  if (colKey === "epi") return `<td${cls}>${food.epi}</td>`;
  if (colKey === "healthScore") {
    const val = Number(food.healthScore);
    return `<td${cls}><span class="badge ${scoreBadgeClass(val)}">${val.toFixed(1)}</span></td>`;
  }
  if (colKey === "weeklyGrams") {
    return `<td${cls}>${formatMetricVal(food.weeklyGrams)}</td>`;
  }
  if (colKey === "impact") {
    return `<td${cls}>${Number(food.impact).toFixed(1)}</td>`;
  }

  const lookup = lookupByName[normKey(food.name)];
  const val = lookup ? lookup[colKey] : null;
  return `<td${cls}>${formatMetricVal(val)}</td>`;
}

function renderApp() {
  setText("foodCount", foods.length);
  syncTopMetricUI();

  const indicators = computeDashboardIndicators(foods, lookupByName);

  setKpiValue(
    "overallHealthScore",
    indicators.overallHealthScore,
    indicators.overallHealthScore !== null ? indicators.overallHealthScore.toFixed(1) : "—",
    kpiTierClass(indicators.overallHealthScore)
  );
  setKpiValue(
    "foodQualityScore",
    indicators.foodQualityScore,
    indicators.foodQualityScore !== null ? indicators.foodQualityScore.toFixed(1) : "—",
    kpiTierClass(indicators.foodQualityScore)
  );
  setKpiValue(
    "nutrientCompletenessScore",
    indicators.nutrientCompleteness,
    indicators.nutrientCompleteness !== null ? indicators.nutrientCompleteness.toFixed(1) : "—",
    kpiTierClass(indicators.nutrientCompleteness)
  );
  setKpiValue(
    "guardrailScore",
    indicators.guardrailScore,
    indicators.guardrailScore !== null ? indicators.guardrailScore.toFixed(1) : "—",
    kpiTierClass(indicators.guardrailScore)
  );
  setKpiValue(
    "servingsPerDay",
    indicators.servingsPerDay,
    indicators.servingsPerDay !== null ? indicators.servingsPerDay.toFixed(1) : "—",
    servingsTierClass(indicators.servingsPerDay)
  );
  setKpiValue(
    "totalItems",
    foods.length,
    String(foods.length),
    null
  );

  renderBreakdownPanels();

  const isHealthMode = topMetric === "healthScore";
  const top = [...foods]
    .sort((a, b) => {
      const valA = isHealthMode ? (Number(a.healthScore) || 0) : (Number(a.impact) || 0);
      const valB = isHealthMode ? (Number(b.healthScore) || 0) : (Number(b.impact) || 0);
      if (valB !== valA) {
        return topSortDir === "asc" ? valA - valB : valB - valA;
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, 10);

  const topListEl = document.getElementById("topFoodsList");
  if (topListEl) {
    topListEl.innerHTML = top.map((f) => {
      const metricVal = isHealthMode ? (Number(f.healthScore) || 0) : (Number(f.impact) || 0);
      const metricLabel = isHealthMode ? "Health Score" : "Dietary Impact";
      return `
        <div class="food-item">
          <div>
            <strong>${escapeHtml(f.name)}</strong>
            <div class="food-meta">Nutri ${f.nutri} • Yuka ${f.yuka} • OFF ${f.off} • Epi ${f.epi}${f.weeklyGrams ? ` • ${f.weeklyGrams}g/wk` : ""}</div>
          </div>
          <span class="badge ${scoreBadgeClass(metricVal)}" title="${metricLabel}">${metricVal.toFixed(1)}</span>
        </div>
      `;
    }).join("");
  }

  renderCatalog();
  if (selectedFoodName) {
    renderDetailPanel();
  }
}

function renderCatalog() {
  const q = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
  const nutriFilter = document.getElementById("filterNutri")?.value || "ALL";
  const sortDir = document.getElementById("sortDirBtn")?.dataset.dir || "desc";
  const activeCols = getActiveColumns();
  const sortField = resolveSortField(activeCols);
  const arrow = sortDir === "asc" ? "↑" : "↓";
  const filterDetails = getActiveFilterDetails();

  updateFilterIndicators(filterDetails);

  const activeColDef = ALL_COLUMN_DEFS.find(c => c.key === sortField);
  const sortLabel = sortField === "name" ? "Product" : (activeColDef ? activeColDef.label : sortField);
  const sortBadgeEl = document.getElementById("sortSummaryBadge");
  if (sortBadgeEl) {
    sortBadgeEl.innerHTML = `<strong>${escapeHtml(sortLabel)} ${arrow}</strong>`;
  }

  const filtered = foods
    .filter((f) => {
      if (q && !f.name.toLowerCase().includes(q)) return false;
      if (nutriFilter !== "ALL" && f.nutri !== nutriFilter) return false;
      if (!matchesNumericFilter(f.yuka, "opYuka", "valYuka")) return false;
      if (!matchesNumericFilter(f.off, "opOff", "valOff")) return false;
      if (!matchesNumericFilter(f.epi, "opEpi", "valEpi")) return false;
      if (!matchesNumericFilter(f.healthScore, "opHealth", "valHealth")) return false;
      if (!matchesNumericFilter(f.impact, "opImpact", "valImpact")) return false;
      return true;
    })
    .sort((a, b) => compareFoods(a, b, sortField, sortDir));

  const filteredColsCount = Object.keys(filterDetails).length;
  const filterSummaryText = filteredColsCount > 0 ? ` • ${filteredColsCount} filtered` : "";
  setText("filteredCount", `Showing ${filtered.length} of ${foods.length}${filterSummaryText}`);

  const container = document.getElementById("foodList");
  if (!container) return;

  if (filtered.length === 0) {
    container.innerHTML = `<p class="hint" style="padding:12px;">No matching foods found.</p>`;
    syncTopScrollBar();
    return;
  }

  const isNameSorted = sortField === "name";
  const nameThClasses = ["sortable-th", "sticky-col"];
  if (isNameSorted) nameThClasses.push("sorted-col");
  const nameIndicator = isNameSorted ? `<span class="sort-indicator">${arrow}</span>` : "";

  const headerCells = activeCols.map((col) => {
    const isSorted = col.key === sortField;
    const filterExpr = filterDetails[col.key];
    const thClasses = ["sortable-th"];
    if (isSorted) thClasses.push("sorted-col");
    if (filterExpr) thClasses.push("filtered-col-th");

    const sortIndicator = isSorted ? `<span class="sort-indicator">${arrow}</span>` : "";
    const filterTag = filterExpr
      ? `<span class="filter-col-tag" title="Filtered: ${escapeHtml(filterExpr)}">⚡ ${escapeHtml(filterExpr)}</span>`
      : "";

    return `<th class="${thClasses.join(" ")}" data-sort-col="${col.key}">${escapeHtml(col.label)}${sortIndicator}${filterTag}</th>`;
  }).join("");

  const bodyRows = filtered.map((f) => {
    const isSelected = selectedFoodName === f.name;
    const rowClass = isSelected ? ' class="selected-row"' : "";
    const nameCellClasses = ["sticky-col"];
    if (isNameSorted) nameCellClasses.push("sorted-col-cell");
    const hasPhoto = Boolean(productPhotos[normKey(f.name)]);
    const photoIcon = hasPhoto ? '<span class="photo-dot" title="Has photo">🖼️</span>' : "";

    const metricCells = activeCols
      .map((col) => renderColumnCell(f, col.key, col.key === sortField, Boolean(filterDetails[col.key])))
      .join("");
    return `
      <tr${rowClass}>
        <td class="${nameCellClasses.join(" ")}"><button type="button" class="product-link-btn" data-product-name="${escapeHtml(f.name)}">${escapeHtml(f.name)}</button>${photoIcon}</td>
        ${metricCells}
      </tr>
    `;
  }).join("");

  container.innerHTML = `
    <table class="food-table">
      <thead>
        <tr>
          <th class="${nameThClasses.join(" ")}" data-sort-col="name">Product${nameIndicator}</th>
          ${headerCells}
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;

  container.querySelectorAll("th[data-sort-col]").forEach((th) => {
    th.addEventListener("click", () => {
      const colKey = th.dataset.sortCol;
      const dirBtn = document.getElementById("sortDirBtn");
      if (currentSortField === colKey) {
        const nextDir = dirBtn.dataset.dir === "desc" ? "asc" : "desc";
        dirBtn.dataset.dir = nextDir;
        dirBtn.textContent = nextDir === "desc" ? "↓ Desc" : "↑ Asc";
      } else {
        currentSortField = colKey;
        const defaultDir = colKey === "name" ? "asc" : "desc";
        dirBtn.dataset.dir = defaultDir;
        dirBtn.textContent = defaultDir === "desc" ? "↓ Desc" : "↑ Asc";
      }
      renderCatalog();
    });
  });

  container.querySelectorAll("button[data-product-name]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openProductDetail(btn.dataset.productName);
    });
  });

  requestAnimationFrame(syncTopScrollBar);
}

document.querySelectorAll('#columnToggles input[type="checkbox"]').forEach((cb) => {
  cb.addEventListener("change", () => {
    const checked = Array.from(document.querySelectorAll('#columnToggles input[type="checkbox"]:checked'))
      .map(el => el.dataset.col);
    saveCoreVisibleColumns(checked);
    renderCatalog();
  });
});

async function handleGroupToggle(storageKey, isChecked) {
  localStorage.setItem(storageKey, String(isChecked));
  renderCatalog();
  if (isChecked && accessToken && !lookupLoaded) {
    setStatus("Loading Lookup tab columns...");
    await fetchLookupDataIfNeeded();
    setStatus(`Synced (${foods.length} items) • ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
    renderCatalog();
    if (selectedFoodName) renderDetailPanel();
  }
}

document.getElementById("toggleNutrientsGroup")?.addEventListener("change", (e) => {
  handleGroupToggle(NUTRIENTS_GROUP_KEY, e.currentTarget.checked);
});

document.getElementById("toggleEnergyGroup")?.addEventListener("change", (e) => {
  handleGroupToggle(ENERGY_GROUP_KEY, e.currentTarget.checked);
});

document.getElementById("sortDirBtn")?.addEventListener("click", (e) => {
  const btn = e.currentTarget;
  const nextDir = btn.dataset.dir === "desc" ? "asc" : "desc";
  btn.dataset.dir = nextDir;
  btn.textContent = nextDir === "desc" ? "↓ Desc" : "↑ Asc";
  renderCatalog();
});

document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
  document.getElementById("searchInput").value = "";
  document.getElementById("filterNutri").value = "ALL";
  currentSortField = "healthScore";
  const dirBtn = document.getElementById("sortDirBtn");
  dirBtn.dataset.dir = "desc";
  dirBtn.textContent = "↓ Desc";
  ["opYuka", "opOff", "opEpi", "opHealth", "opImpact"].forEach((id) => {
    document.getElementById(id).value = "any";
  });
  ["valYuka", "valOff", "valEpi", "valHealth", "valImpact"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  saveCoreVisibleColumns(CORE_COLUMNS.map(c => c.key));
  localStorage.setItem(NUTRIENTS_GROUP_KEY, "false");
  localStorage.setItem(ENERGY_GROUP_KEY, "false");
  syncColumnControls();
  renderCatalog();
});

[
  "searchInput",
  "filterNutri",
  "opYuka", "valYuka",
  "opOff", "valOff",
  "opEpi", "valEpi",
  "opHealth", "valHealth",
  "opImpact", "valImpact"
].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("input", renderCatalog);
    el.addEventListener("change", renderCatalog);
  }
});

// --- Add Form & Live Preview ---
function saltGramsToSodiumMg(saltGrams) {
  const g = parseNum(saltGrams);
  if (g === null || !Number.isFinite(g)) return null;
  return g * 400;
}

function updateSaltSodiumPreview() {
  const saltEl = document.getElementById("gSalt");
  const hintEl = document.getElementById("saltToSodiumHint");
  if (!saltEl || !hintEl) return;

  const sodiumMg = saltGramsToSodiumMg(saltEl.value);
  hintEl.textContent = sodiumMg !== null
    ? `= ${formatMetricVal(sodiumMg)} mg sodium`
    : "= 0 mg sodium";
}

document.getElementById("gSalt")?.addEventListener("input", updateSaltSodiumPreview);

function updatePreview() {
  const score = computeHealthScore(
    document.getElementById("fNutri")?.value,
    document.getElementById("fYuka")?.value,
    document.getElementById("fOff")?.value,
    document.getElementById("fEpi")?.value
  );
  setText("previewScore", score.toFixed(1));
}

["fNutri", "fYuka", "fOff", "fEpi"].forEach(id => {
  document.getElementById(id)?.addEventListener("input", updatePreview);
});

function collectNutrientAndGuardrailInputs() {
  const metrics = {};
  for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
    if (col.key === "sodium") {
      const saltVal = document.getElementById("gSalt")?.value;
      metrics.sodium = saltVal === "" || saltVal === undefined ? null : saltGramsToSodiumMg(saltVal);
      continue;
    }
    const raw = document.getElementById(col.inputId)?.value;
    metrics[col.key] = raw === "" || raw === undefined ? null : parseNum(raw);
  }
  return metrics;
}

function populateNutrientAndGuardrailFromOff(nutriments = {}) {
  const mapping = {
    nFiber: parseNum(nutriments.fiber_100g),
    nProtein: parseNum(nutriments.proteins_100g),
    nPotassium: parseNum(nutriments.potassium_100g) !== null
      ? parseNum(nutriments.potassium_100g) * 1000
      : null,
    nMagnesium: parseNum(nutriments.magnesium_100g) !== null
      ? parseNum(nutriments.magnesium_100g) * 1000
      : null,
    nCalcium: parseNum(nutriments.calcium_100g) !== null
      ? parseNum(nutriments.calcium_100g) * 1000
      : null,
    nIron: parseNum(nutriments.iron_100g) !== null
      ? parseNum(nutriments.iron_100g) * 1000
      : null,
    nVitC: parseNum(nutriments["vitamin-c_100g"]) !== null
      ? parseNum(nutriments["vitamin-c_100g"]) * 1000
      : null,
    nVitA: parseNum(nutriments["vitamin-a_100g"]) !== null
      ? parseNum(nutriments["vitamin-a_100g"]) * 1000000
      : null,
    nVitB12: parseNum(nutriments["vitamin-b12_100g"]) !== null
      ? parseNum(nutriments["vitamin-b12_100g"]) * 1000000
      : null,
    gCalories: parseNum(nutriments["energy-kcal_100g"]),
    gTotalFat: parseNum(nutriments.fat_100g),
    gSatFat: parseNum(nutriments["saturated-fat_100g"]),
    gCarbs: parseNum(nutriments.carbohydrates_100g),
    gSugars: parseNum(nutriments.sugars_100g)
  };

  Object.entries(mapping).forEach(([inputId, val]) => {
    const el = document.getElementById(inputId);
    if (el && val !== null && Number.isFinite(val)) {
      el.value = formatMetricVal(val);
    }
  });

  const salt100g = parseNum(nutriments.salt_100g);
  const sodium100g = parseNum(nutriments.sodium_100g);
  const resolvedSaltGrams = salt100g !== null
    ? salt100g
    : (sodium100g !== null ? sodium100g * 2.5 : null);

  const saltInput = document.getElementById("gSalt");
  if (saltInput && resolvedSaltGrams !== null && Number.isFinite(resolvedSaltGrams)) {
    saltInput.value = formatMetricVal(resolvedSaltGrams);
    updateSaltSodiumPreview();
  }
}

document.getElementById("addFoodForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nutri = document.getElementById("fNutri").value;
  const yuka = parseFloat(document.getElementById("fYuka").value);
  const off = parseFloat(document.getElementById("fOff").value);
  const epi = parseFloat(document.getElementById("fEpi").value);
  const item = {
    name: document.getElementById("fName").value.trim(),
    nutri,
    yuka,
    off,
    epi,
    healthScore: computeHealthScore(nutri, yuka, off, epi),
    grams: parseFloat(document.getElementById("fGrams").value) || 0,
    freq: parseFloat(document.getElementById("fFreq").value) || 0,
    metrics: collectNutrientAndGuardrailInputs()
  };
  await appendFoodRow(item);
  e.target.reset();
  updateSaltSodiumPreview();
  updatePreview();
});

// --- Open Food Facts Barcode Scanner ---
document.getElementById("scanBarcodeBtn")?.addEventListener("click", async () => {
  const readerEl = document.getElementById("reader");
  const stopBtn = document.getElementById("stopScanBtn");
  const statusEl = document.getElementById("offStatus");

  readerEl.classList.remove("hidden");
  stopBtn.classList.remove("hidden");
  statusEl.textContent = "Point camera at a product barcode...";

  html5QrCode = new Html5Qrcode("reader");
  await html5QrCode.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: { width: 250, height: 140 } },
    async (barcode) => {
      await stopScanner();
      statusEl.textContent = `Barcode ${barcode} found — fetching Open Food Facts...`;
      await lookupOpenFoodFacts(barcode);
    }
  );
});

document.getElementById("stopScanBtn")?.addEventListener("click", stopScanner);

async function stopScanner() {
  if (html5QrCode) {
    try { await html5QrCode.stop(); } catch (_) {}
    html5QrCode = null;
  }
  document.getElementById("reader")?.classList.add("hidden");
  document.getElementById("stopScanBtn")?.classList.add("hidden");
}

function estimateYukaScoreFromOff(product) {
  if (!product || typeof product !== "object") return null;

  const grade = String(product.nutriscore_grade || "").toUpperCase();
  let nutritionScore = NUTRI_MAP[grade];
  if (nutritionScore === undefined && typeof product.nutriscore_score === "number") {
    const clamped = Math.max(-15, Math.min(40, product.nutriscore_score));
    nutritionScore = Math.round(((40 - clamped) / 55) * 100);
  }
  if (nutritionScore === undefined) nutritionScore = 50;

  const additives = Array.isArray(product.additives_tags) ? product.additives_tags : [];
  const additiveScore = Math.max(0, 100 - additives.length * 18);

  const labels = Array.isArray(product.labels_tags)
    ? product.labels_tags.map(l => String(l).toLowerCase())
    : [];
  const isOrganic = labels.some(l => l.includes("organic") || l.includes("bio"));
  const organicScore = isOrganic ? 100 : 0;

  const rawYuka = 0.6 * nutritionScore + 0.3 * additiveScore + 0.1 * organicScore;
  return Math.max(0, Math.min(100, Math.round(rawYuka)));
}

async function lookupOpenFoodFacts(barcode) {
  const statusEl = document.getElementById("offStatus");
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
    const data = await res.json();
    if (data.status !== 1 || !data.product) {
      statusEl.textContent = "Product not found in Open Food Facts. Enter details manually.";
      return;
    }
    const p = data.product;
    document.getElementById("fName").value = p.product_name || p.generic_name || "";

    if (p.nutriscore_grade && NUTRI_MAP[p.nutriscore_grade.toUpperCase()] !== undefined) {
      document.getElementById("fNutri").value = p.nutriscore_grade.toUpperCase();
    }

    const novaMap = { 1: 95, 2: 75, 3: 50, 4: 20 };
    if (p.nova_group && novaMap[p.nova_group]) {
      document.getElementById("fOff").value = novaMap[p.nova_group];
    }

    const estYuka = estimateYukaScoreFromOff(p);
    const yukaInput = document.getElementById("fYuka");
    if (estYuka !== null && yukaInput) {
      yukaInput.value = estYuka;
    }

    populateNutrientAndGuardrailFromOff(p.nutriments);
    updatePreview();
    statusEl.textContent =
      `Loaded "${p.product_name || barcode}" from Open Food Facts. ` +
      (estYuka !== null
        ? `Estimated Yuka score (${estYuka}) and available nutrients/guardrails filled — verify & add Epi Score.`
        : "Available nutrients/guardrails filled — add Yuka & Epi Score.");
  } catch (err) {
    statusEl.textContent = "Error querying Open Food Facts.";
  }
}

// --- Tabs & Init ---
function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tabName));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.toggle("active", c.id === `tab-${tabName}`));
  if (tabName === "catalog") {
    renderCatalog();
    requestAnimationFrame(() => {
      syncTopScrollBar();
    });
  }
}

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

window.addEventListener("load", () => {
  loadSettingsUI();
  syncColumnControls();
  syncTopMetricUI();
  initScrollSyncListeners();
  updateSaltSodiumPreview();
  updatePreview();
  setTimeout(initGoogleAuth, 600);
});