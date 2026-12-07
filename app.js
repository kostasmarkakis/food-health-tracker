const STORAGE_KEY = "food_tracker_config_v1";
const COLUMN_PREFS_KEY = "food_tracker_columns_v2";
const PHOTO_MAP_KEY = "food_tracker_photos_v1";
const SCOPES = "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";

const NUTRI_MAP = { A: 100, B: 75, C: 50, D: 25, E: 0 };

const DEFAULT_CONFIG = {
  clientId: "",
  spreadsheetId: "1X6ZyKBCrsx6eM8zWT15s_CDtFV4zZMlzCXpUoSsB54c",
  sheetName: "Overall",
  driveFolder: ""
};

const CORE_COLUMNS = [
  { key: "nutri", label: "Nutri", sortable: true, editable: true },
  { key: "yuka", label: "Yuka", sortable: true, editable: true },
  { key: "off", label: "OFF", sortable: true, editable: true },
  { key: "epi", label: "Epi Score", sortable: true, editable: true },
  { key: "healthScore", label: "Health Score", sortable: true, editable: false },
  { key: "impact", label: "Dietary Impact", sortable: true, editable: false }
];

const QUANTITY_GROUP_COLUMNS = [
  { key: "qtyLabel", label: "Quantity", sortable: true, editable: true },
  { key: "qtyGrams", label: "Qty (g)", sortable: true, editable: true },
  { key: "freq", label: "Freq / wk", sortable: true, editable: true },
  { key: "weeklyGrams", label: "Weekly Qty (g)", sortable: true, editable: false }
];

const NUTRIENT_COLUMNS = [
  { key: "fiber", label: "Fiber (g)", aliases: ["fiber", "fibre", "fiber (g)", "dietary fiber"] },
  { key: "protein", label: "Protein (g)", aliases: ["protein", "protein (g)", "proteins"] },
  { key: "potassium", label: "Potassium (mg)", aliases: ["potassium", "potassium (mg)"] },
  { key: "magnesium", label: "Magnesium (mg)", aliases: ["magnesium", "magnesium (mg)"] },
  { key: "calcium", label: "Calcium (mg)", aliases: ["calcium", "calcium (mg)"] },
  { key: "iron", label: "Iron (mg)", aliases: ["iron", "iron (mg)"] },
  { key: "vitC", label: "Vit C (mg)", aliases: ["vitamin c", "vit c", "vitamin c (mg)", "vit c (mg)"] },
  { key: "vitA", label: "Vit A (µg)", aliases: ["vitamin a", "vit a", "vitamin a (µg)", "vit a (ug)"] },
  { key: "vitB12", label: "Vit B12 (µg)", aliases: ["vitamin b12", "vit b12", "vitamin b12 (µg)", "vit b12 (ug)"] }
];

const ENERGY_COLUMNS = [
  { key: "calories", label: "Calories (kcal)", aliases: ["calories", "energy", "kcal", "calories (kcal)"] },
  { key: "totalFat", label: "Total Fat (g)", aliases: ["total fat", "fat", "total fat (g)", "fat (g)"] },
  { key: "satFat", label: "Sat. Fat (g)", aliases: ["saturated fat", "sat fat", "sat. fat", "saturated fat (g)"] },
  { key: "carbs", label: "Carbs (g)", aliases: ["carbs", "carbohydrates", "carbs (g)", "carbohydrates (g)"] },
  { key: "sugars", label: "Sugars (g)", aliases: ["sugars", "sugar", "sugars (g)", "sugars / sugar"] },
  { key: "sodium", label: "Sodium (mg)", aliases: ["sodium", "sodium (mg)", "salt", "salt (g)"] }
];

const WEEKLY_NUTRIENT_TARGETS = {
  fiber: { label: "Fiber", target: 175, unit: "g" },
  protein: { label: "Protein", target: 540, unit: "g" },
  potassium: { label: "Potassium", target: 24500, unit: "mg" },
  magnesium: { label: "Magnesium", target: 2450, unit: "mg" },
  calcium: { label: "Calcium", target: 7000, unit: "mg" },
  iron: { label: "Iron", target: 77, unit: "mg" },
  vitC: { label: "Vitamin C", target: 700, unit: "mg" },
  vitA: { label: "Vitamin A", target: 5250, unit: "mcg" },
  vitB12: { label: "Vitamin B12", target: 28, unit: "mcg" }
};

const WEEKLY_ENERGY_TARGETS = {
  calories: { label: "Calories", target: 16500, unit: "kcal" },
  totalFat: { label: "Total Fat", target: 550, unit: "g" },
  satFat: { label: "Saturated Fat", target: 160, unit: "g" },
  carbs: { label: "Carbohydrates", target: 1900, unit: "g" },
  sugars: { label: "Sugars", target: 630, unit: "g" },
  sodium: { label: "Sodium", target: 14000, unit: "mg" }
};

const DEFAULT_COLUMN_PREFS = {
  cols: ["nutri", "yuka", "off", "epi", "healthScore", "impact"],
  showQuantitiesGroup: false,
  showNutrientsGroup: false,
  showEnergyGroup: false
};

let config = loadConfig();
let columnPrefs = loadColumnPrefs();
let photoMap = loadPhotoMap();
let tokenClient = null;
let accessToken = null;
let foods = [];
let editingRowNumber = null;
let savingRowNumber = null;
let selectedFoodName = null;
let activeGalleryPhotos = [];
let activeGalleryIndex = 0;
let driveFolderCache = { key: "", folderId: null };
let drivePrefixCache = new Map();
let coverageRows = [];
let guardrailRows = [];
let sheetDashboardOverrides = {
  overallHealthScore: null,
  foodQualityScore: null,
  nutrientCompleteness: null,
  guardrailScore: null,
  servingsPerDay: null
};
let activeBreakdownPanels = {
  coverage: false,
  guardrail: false
};
let sortState = {
  key: "healthScore",
  dir: "desc"
};
let topSortState = {
  metric: "impact",
  dir: "desc"
};
let html5QrCode = null;
let syncingTopScroll = false;
let syncingTableScroll = false;

const el = (id) => document.getElementById(id);

function setText(id, text) {
  const node = el(id);
  if (node) node.textContent = String(text ?? "");
}

function loadConfig() {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

function loadColumnPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLUMN_PREFS_KEY) || "{}");
    const validKeys = new Set(CORE_COLUMNS.map((c) => c.key));
    const cols = Array.isArray(parsed.cols)
      ? parsed.cols.filter((k) => validKeys.has(k))
      : [...DEFAULT_COLUMN_PREFS.cols];
    return {
      cols,
      showQuantitiesGroup: Boolean(parsed.showQuantitiesGroup),
      showNutrientsGroup: Boolean(parsed.showNutrientsGroup),
      showEnergyGroup: Boolean(parsed.showEnergyGroup)
    };
  } catch {
    return { ...DEFAULT_COLUMN_PREFS, cols: [...DEFAULT_COLUMN_PREFS.cols] };
  }
}

function saveColumnPrefs() {
  localStorage.setItem(COLUMN_PREFS_KEY, JSON.stringify(columnPrefs));
}

function normalizeFoodKey(name) {
  return String(name || "").trim().toLowerCase();
}

function toSlugPrefix(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function loadPhotoMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(PHOTO_MAP_KEY) || "{}");
    const normalized = {};
    Object.entries(raw || {}).forEach(([k, v]) => {
      const key = normalizeFoodKey(k);
      if (!key) return;
      if (Array.isArray(v)) {
        normalized[key] = v.filter(Boolean);
      } else if (typeof v === "string" && v.trim()) {
        normalized[key] = [v.trim()];
      }
    });
    return normalized;
  } catch {
    return {};
  }
}

function savePhotoMap() {
  localStorage.setItem(PHOTO_MAP_KEY, JSON.stringify(photoMap));
}

function getManualPhotosForFood(name) {
  const key = normalizeFoodKey(name);
  if (!key) return [];
  const list = photoMap[key];
  return Array.isArray(list) ? list.filter(Boolean) : [];
}

function setManualPhotosForFood(name, list) {
  const key = normalizeFoodKey(name);
  if (!key) return;
  const cleaned = Array.from(new Set((list || []).map((s) => String(s || "").trim()).filter(Boolean)));
  if (cleaned.length) {
    photoMap[key] = cleaned;
  } else {
    delete photoMap[key];
  }
  savePhotoMap();
}

function extractDriveFileId(urlOrId) {
  const raw = String(urlOrId || "").trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
  const matchD = raw.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD) return matchD[1];
  const matchOpen = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchOpen) return matchOpen[1];
  return null;
}

function resolvePhotoUrl(src) {
  const raw = String(src || "").trim();
  if (!raw) return "";
  if (raw.startsWith("data:image/")) return raw;
  const driveId = extractDriveFileId(raw);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`;
  }
  return raw;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

function normalizeHeader(h) {
  return String(h || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function parseNum(val, fallback = null) {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/[^0-9.,-]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function computeHealthScore(nutri, yuka, off, epi) {
  const nScore = NUTRI_MAP[String(nutri || "B").toUpperCase()] ?? 50;
  const y = parseNum(yuka, 50);
  const o = parseNum(off, 50);
  const e = parseNum(epi, 50);
  return Number((0.2 * nScore + 0.3 * y + 0.2 * o + 0.3 * e).toFixed(2));
}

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

function getBandColorClass(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  if (n < 50) return "band-purple";
  if (n < 75) return "band-red";
  if (n < 100) return "band-orange";
  if (n <= 110) return "band-blue";
  return "band-green";
}

function setKpiValue(id, value, formattedText, tierClass = null) {
  const node = el(id);
  if (!node) return;
  node.classList.remove("tier-green", "tier-blue", "tier-mid", "tier-low", "tier-muted");
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    node.textContent = "—";
    if (tierClass !== null) node.classList.add("tier-muted");
    return;
  }
  node.textContent = formattedText;
  if (tierClass) node.classList.add(tierClass);
}

function updatePreviewScore() {
  const nutri = el("fNutri").value;
  const yuka = el("fYuka").value;
  const off = el("fOff").value;
  const epi = el("fEpi").value;
  if (yuka === "" && off === "" && epi === "") {
    setText("previewScore", "—");
    return;
  }
  setText("previewScore", computeHealthScore(nutri, yuka, off, epi).toFixed(2));
}

function updateSaltToSodiumHint() {
  const saltG = parseNum(el("gSalt")?.value, 0) || 0;
  const sodiumMg = Math.round(saltG * 400);
  if (el("saltToSodiumHint")) {
    el("saltToSodiumHint").textContent = `= ${sodiumMg} mg sodium`;
  }
}

function initTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((s) => s.classList.remove("active"));
      btn.classList.add("active");
      el(`tab-${btn.dataset.tab}`).classList.add("active");
      if (btn.dataset.tab === "catalog") {
        renderCatalog();
      }
    });
  });
}

function initSettings() {
  el("clientIdInput").value = config.clientId;
  el("sheetIdInput").value = config.spreadsheetId;
  el("sheetNameInput").value = config.sheetName;
  el("driveFolderInput").value = config.driveFolder || "";

  el("settingsToggleBtn").addEventListener("click", () => {
    el("settingsPanel").classList.toggle("hidden");
  });

  el("saveSettingsBtn").addEventListener("click", () => {
    config.clientId = el("clientIdInput").value.trim();
    config.spreadsheetId = el("sheetIdInput").value.trim();
    config.sheetName = el("sheetNameInput").value.trim() || "Overall";
    config.driveFolder = el("driveFolderInput").value.trim();
    saveConfig();
    driveFolderCache = { key: "", folderId: null };
    drivePrefixCache.clear();
    setupGoogleAuth();
    el("settingsPanel").classList.add("hidden");
    setText("syncStatus", "Settings saved");
    if (accessToken) {
      fetchSheetData();
    }
    if (selectedFoodName) {
      const match = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
      if (match) renderDetailPanel(match);
    }
  });
}

function setupGoogleAuth() {
  if (!config.clientId || !window.google?.accounts?.oauth2) return;
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: config.clientId,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) {
        setText("syncStatus", `Auth error: ${resp.error}`);
        return;
      }
      accessToken = resp.access_token;
      setText("authBtn", "Connected ✓");
      setText("syncStatus", `Connected to "${config.sheetName}"`);
      fetchSheetData();
    }
  });
}

function ensureAuth(interactive = true) {
  return new Promise((resolve, reject) => {
    if (accessToken) return resolve(accessToken);
    if (!config.clientId) {
      el("settingsPanel").classList.remove("hidden");
      return reject(new Error("Please enter your Google OAuth Client ID in Settings."));
    }
    if (!tokenClient) setupGoogleAuth();
    if (!tokenClient) return reject(new Error("Google Identity Services not loaded yet."));

    const prevCallback = tokenClient.callback;
    tokenClient.callback = (resp) => {
      tokenClient.callback = prevCallback;
      if (resp.error) {
        setText("syncStatus", `Auth error: ${resp.error}`);
        return reject(new Error(resp.error));
      }
      accessToken = resp.access_token;
      setText("authBtn", "Connected ✓");
      setText("syncStatus", `Connected to "${config.sheetName}"`);
      resolve(accessToken);
    };
    tokenClient.requestAccessToken({ prompt: interactive ? "consent" : "" });
  });
}

async function sheetsApiRequest(path, options = {}) {
  const token = await ensureAuth(true);
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sheets API (${res.status}): ${errText}`);
  }
  return res.json();
}

async function driveApiRequest(path) {
  const token = await ensureAuth(true);
  const res = await fetch(`https://www.googleapis.com/drive/v3${path}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive API (${res.status}): ${errText}`);
  }
  return res.json();
}

function escapeDriveQueryValue(val) {
  return String(val || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function resolveDriveFolderId(folderInput) {
  const raw = String(folderInput || "").trim();
  if (!raw) return null;
  if (driveFolderCache.key === raw) return driveFolderCache.folderId;

  const extractedId = extractDriveFileId(raw);
  if (extractedId && !raw.includes("/")) {
    driveFolderCache = { key: raw, folderId: extractedId };
    return extractedId;
  }

  const segments = raw.split("/").map((s) => s.trim()).filter(Boolean);
  let parentId = "root";
  for (const seg of segments) {
    const q = encodeURIComponent(
      `name = '${escapeDriveQueryValue(seg)}' and '${escapeDriveQueryValue(parentId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
    );
    const data = await driveApiRequest(`/files?q=${q}&fields=files(id,name)&pageSize=10`);
    const folder = data.files?.[0];
    if (!folder) {
      driveFolderCache = { key: raw, folderId: null };
      return null;
    }
    parentId = folder.id;
  }

  driveFolderCache = { key: raw, folderId: parentId };
  return parentId;
}

async function findDrivePhotosByPrefix(foodName) {
  const slug = toSlugPrefix(foodName);
  if (!slug || !accessToken) return [];

  const cacheKey = `${config.driveFolder || ""}::${slug}`;
  if (drivePrefixCache.has(cacheKey)) {
    return drivePrefixCache.get(cacheKey);
  }

  try {
    const folderId = await resolveDriveFolderId(config.driveFolder);
    const clauses = [
      `mimeType contains 'image/'`,
      `trashed = false`,
      `name contains '${escapeDriveQueryValue(slug)}'`
    ];
    if (folderId) {
      clauses.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
    }
    const q = encodeURIComponent(clauses.join(" and "));
    const data = await driveApiRequest(
      `/files?q=${q}&fields=files(id,name,mimeType)&orderBy=name&pageSize=30`
    );
    const prefixRe = new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:-\\d+|_\\d+|\\s+\\d+)?\\.[^.]+$`, "i");
    const matches = (data.files || [])
      .filter((f) => prefixRe.test(String(f.name || "").trim()))
      .map((f) => ({
        src: `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w1200`,
        label: f.name
      }));
    drivePrefixCache.set(cacheKey, matches);
    return matches;
  } catch {
    return [];
  }
}

function findColIndex(headers, candidates) {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function findExactColIndex(headers, candidates) {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand);
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Extracts per-food values AND sums true weekly totals directly from a tab
 * (such as Nutrients or Guardrails) where rows represent foods and columns represent nutrients.
 * Importantly, values in the Nutrients/Guardrails tab are already in their row units (e.g., weekly grams/mg/mcg),
 * so we sum them directly without multiplying by weeklyGrams / 100.
 */
function parseTabFoodTotalsAndMap(rows, fieldDefs) {
  const byName = new Map();
  const weeklyTotals = {};
  fieldDefs.forEach((f) => {
    weeklyTotals[f.key] = 0;
  });

  if (!rows || rows.length < 2) return { byName, weeklyTotals, hasFoodRows: false };

  const headers = rows[0].map(normalizeHeader);
  const nameIdx = findColIndex(headers, ["product name", "food", "name", "item"]);
  const colIndices = {};
  fieldDefs.forEach((field) => {
    colIndices[field.key] = findColIndex(headers, field.aliases);
  });

  let hasFoodRows = false;
  for (let i = 1; i < rows.length; i++) {
    const rawName = String(rows[i]?.[nameIdx] ?? "").trim();
    if (!rawName) continue;
    if (/^(total|average|overall|summary|target|limit|goal|reference|score|adherence|coverage)$/i.test(rawName)) {
      continue;
    }

    hasFoodRows = true;
    const keyName = rawName.toLowerCase();
    const entry = byName.get(keyName) || {};

    Object.entries(colIndices).forEach(([key, idx]) => {
      if (idx === -1) return;
      const val = parseNum(rows[i][idx], null);
      if (val !== null) {
        const normalizedVal = key === "sodium" && headers[idx]?.includes("salt") ? val * 400 : val;
        if (entry[key] === undefined) entry[key] = normalizedVal;
        weeklyTotals[key] = (weeklyTotals[key] || 0) + normalizedVal;
      }
    });

    byName.set(keyName, entry);
  }

  return { byName, weeklyTotals, hasFoodRows };
}

function parseBreakdownRows(rows, labelCandidates, scoreCandidates, extraMetaBuilder, isEnergy = false) {
  if (!rows || rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeader);
  const labelIdx = findColIndex(headers, labelCandidates);
  if (labelIdx === -1) return [];

  const scoreIdx = findColIndex(headers, scoreCandidates);
  const intakeIdx = findColIndex(headers, ["weekly intake", "intake", "actual", "weekly total"]);
  const limitIdx = findColIndex(headers, ["weekly limit", "weekly target", "limit", "target", "goal", "reference"]);

  const items = [];
  for (let i = 1; i < rows.length; i++) {
    const name = String(rows[i][labelIdx] || "").trim();
    if (!name || /^(overall|total|average|summary|score)$/i.test(name)) continue;

    let score = scoreIdx !== -1 ? parseNum(rows[i][scoreIdx], null) : null;
    if (score === null && intakeIdx !== -1 && limitIdx !== -1) {
      const intake = parseNum(rows[i][intakeIdx], null);
      const limit = parseNum(rows[i][limitIdx], null);
      if (intake !== null && limit && limit > 0) {
        score = isEnergy
          ? (intake <= 0 ? 100 : Math.min(100, (limit / intake) * 100))
          : (intake / limit) * 100;
      }
    }
    if (score === null) continue;

    items.push({
      name,
      score,
      meta: extraMetaBuilder ? extraMetaBuilder(rows[i], headers) : ""
    });
  }
  return items;
}

function renderBreakdownPanel(panelType) {
  const isCoverage = panelType === "coverage";
  const panelEl = el(isCoverage ? "coverageRatioPanel" : "guardrailAdherencePanel");
  const listEl = el(isCoverage ? "coverageRatioList" : "guardrailAdherenceList");
  const cardEl = el(isCoverage ? "nutrientKpiCard" : "guardrailKpiCard");
  const items = isCoverage ? coverageRows : guardrailRows;
  const isOpen = Boolean(activeBreakdownPanels[panelType]);

  panelEl.classList.toggle("hidden", !isOpen);
  cardEl.classList.toggle("is-active", isOpen);
  cardEl.setAttribute("aria-expanded", String(isOpen));

  if (!isOpen) return;

  if (!items.length) {
    listEl.innerHTML = `<p class="hint">No breakdown rows found in the ${isCoverage ? "Nutrients" : "Energy"} data yet.</p>`;
    return;
  }

  listEl.innerHTML = items
    .map((item) => {
      const bandClass = getBandColorClass(item.score);
      const formattedVal = `${Number(item.score.toFixed(1))}%`;
      return `
        <div class="breakdown-item ${bandClass}">
          <div>
            <div class="breakdown-title">${escapeHtml(item.name)}</div>
            ${item.meta ? `<div class="breakdown-sub">${escapeHtml(item.meta)}</div>` : ""}
          </div>
          <div class="breakdown-metric ${bandClass}">${formattedVal}</div>
        </div>
      `;
    })
    .join("");
}

function toggleBreakdownPanel(panelType) {
  activeBreakdownPanels[panelType] = !activeBreakdownPanels[panelType];
  renderBreakdownPanel(panelType);
}

/**
 * Computes all 5 dashboard KPIs:
 * 1. Servings / day = total weekly grams / (211g * 7 days)
 * 2. Food Quality Score = weekly-grams-weighted average of product Health Score
 * 3. Nutrient Completeness = geometric mean (%) of capped [0.01..1] coverage ratios across 9 nutrients
 * 4. Energy Score (Guardrail Adherence) = mean adherence (%) across 6 energy/limit metrics
 * 5. Overall Health Score = 25% Food Quality + 40% Nutrient Completeness + 35% Energy Score
 */
function computeDashboardIndicators(items, covRows, guardRows, overrides = {}) {
  const totalWeeklyGrams = (items || []).reduce((sum, f) => sum + (Number(f.weeklyGrams) || 0), 0);
  const computedServingsPerDay = items && items.length ? totalWeeklyGrams / (211 * 7) : null;
  const servingsPerDay = overrides.servingsPerDay ?? computedServingsPerDay;

  const weightedHealthSum = (items || []).reduce(
    (sum, f) => sum + (Number(f.healthScore) || 0) * (Number(f.weeklyGrams) || 0),
    0
  );
  const computedFoodQuality = totalWeeklyGrams > 0
    ? weightedHealthSum / totalWeeklyGrams
    : (items && items.length
        ? items.reduce((s, f) => s + (Number(f.healthScore) || 0), 0) / items.length
        : null);
  const foodQualityScore = overrides.foodQualityScore ?? computedFoodQuality;

  let computedNutrientCompleteness = null;
  if (covRows && covRows.length) {
    const cappedRatios = covRows.map((c) => Math.max(0.01, Math.min(1, (Number(c.score) || 0) / 100)));
    computedNutrientCompleteness = 100 * Math.exp(
      cappedRatios.reduce((acc, r) => acc + Math.log(r), 0) / cappedRatios.length
    );
  }
  const nutrientCompleteness = overrides.nutrientCompleteness ?? computedNutrientCompleteness;

  let computedGuardrailScore = null;
  if (guardRows && guardRows.length) {
    computedGuardrailScore = guardRows.reduce((acc, g) => acc + (Number(g.score) || 0), 0) / guardRows.length;
  }
  const guardrailScore = overrides.guardrailScore ?? computedGuardrailScore;

  let computedOverallHealth = null;
  if (foodQualityScore !== null && nutrientCompleteness !== null && guardrailScore !== null) {
    computedOverallHealth = 0.25 * foodQualityScore + 0.40 * nutrientCompleteness + 0.35 * guardrailScore;
  } else if (foodQualityScore !== null && nutrientCompleteness !== null) {
    computedOverallHealth = 0.5 * foodQualityScore + 0.5 * nutrientCompleteness;
  } else {
    computedOverallHealth = foodQualityScore;
  }
  const overallHealthScore = overrides.overallHealthScore ?? computedOverallHealth;

  return {
    overallHealthScore,
    foodQualityScore,
    nutrientCompleteness,
    guardrailScore,
    servingsPerDay
  };
}

async function fetchSheetData() {
  try {
    setText("syncStatus", "Syncing...");
    const sheetA1 = `'${config.sheetName.replace(/'/g, "''")}'!A1:Z200`;
    const data = await sheetsApiRequest(`/values/${encodeURIComponent(sheetA1)}?valueRenderOption=UNFORMATTED_VALUE`);
    const rows = data.values || [];
    if (!rows.length) {
      setText("syncStatus", "Sheet is empty");
      return;
    }

    const headers = rows[0].map(normalizeHeader);
    const colMap = {
      name: findColIndex(headers, ["product name", "food", "name", "item"]),
      qtyLabel: findExactColIndex(headers, ["quantity", "serving", "portion"]),
      qtyGrams: findColIndex(headers, ["quantity (grams)", "grams", "portion size (grams)", "qty (g)"]),
      freq: findColIndex(headers, ["frequency (per week)", "frequency", "weekly frequency", "times/wk"]),
      weeklyGrams: findColIndex(headers, ["weekly quantity", "weekly qty", "weekly grams", "weekly (g)"]),
      nutri: findColIndex(headers, ["nutri", "nutriscore", "nutri-score"]),
      yuka: findColIndex(headers, ["yuka"]),
      off: findColIndex(headers, ["off"]),
      epi: findColIndex(headers, ["epi score", "epi"]),
      healthScore: findColIndex(headers, ["health score"]),
      impact: findColIndex(headers, ["dietary impact score", "dietary impact", "impact"])
    };
    if (colMap.qtyLabel === -1) {
      colMap.qtyLabel = findColIndex(headers, ["quantity"]);
    }

    const nutrientColIndices = {};
    const energyColIndices = {};
    NUTRIENT_COLUMNS.forEach((f) => {
      nutrientColIndices[f.key] = findColIndex(headers, f.aliases);
    });
    ENERGY_COLUMNS.forEach((f) => {
      energyColIndices[f.key] = findColIndex(headers, f.aliases);
    });

    let extraByName = new Map();
    let nutrientTabTotals = null;
    let energyTabTotals = null;
    coverageRows = [];
    guardrailRows = [];
    sheetDashboardOverrides = {
      overallHealthScore: null,
      foodQualityScore: null,
      nutrientCompleteness: null,
      guardrailScore: null,
      servingsPerDay: null
    };

    try {
      const [nutrientsRes, guardrailsRes] = await Promise.all([
        sheetsApiRequest(`/values/${encodeURIComponent("Nutrients!A1:Z120")}?valueRenderOption=UNFORMATTED_VALUE`).catch(() => ({ values: [] })),
        sheetsApiRequest(`/values/${encodeURIComponent("Guardrails!A1:Z120")}?valueRenderOption=UNFORMATTED_VALUE`).catch(() => ({ values: [] }))
      ]);

      const nRows = nutrientsRes.values || [];
      const gRows = guardrailsRes.values || [];

      const nParsed = parseTabFoodTotalsAndMap(nRows, NUTRIENT_COLUMNS);
      const gParsed = parseTabFoodTotalsAndMap(gRows, ENERGY_COLUMNS);

      if (nParsed.hasFoodRows) nutrientTabTotals = nParsed.weeklyTotals;
      if (gParsed.hasFoodRows) energyTabTotals = gParsed.weeklyTotals;

      extraByName = new Map(
        [...nParsed.byName.entries(), ...gParsed.byName.entries()].map(([k, v]) => [
          k,
          { ...(nParsed.byName.get(k) || {}), ...(gParsed.byName.get(k) || {}), ...v }
        ])
      );

      coverageRows = parseBreakdownRows(
        nRows,
        ["nutrient", "name", "product name", "item"],
        ["coverage ratio", "coverage", "ratio", "score", "%"],
        (r, h) => {
          const wIdx = findColIndex(h, ["weekly intake", "intake", "actual", "weekly total"]);
          const tIdx = findColIndex(h, ["weekly target", "target", "goal"]);
          const wVal = wIdx !== -1 ? r[wIdx] : "";
          const tVal = tIdx !== -1 ? r[tIdx] : "";
          return wVal !== "" || tVal !== "" ? `${wVal || 0} / ${tVal || 0}` : "";
        },
        false
      );

      guardrailRows = parseBreakdownRows(
        gRows,
        ["guardrail", "energy", "nutrient", "name", "product name", "item"],
        ["adherence score", "adherence", "score", "coverage", "%"],
        (r, h) => {
          const wIdx = findColIndex(h, ["weekly intake", "intake", "actual", "weekly total"]);
          const lIdx = findColIndex(h, ["weekly limit", "weekly target", "limit", "target", "max"]);
          const wVal = wIdx !== -1 ? r[wIdx] : "";
          const lVal = lIdx !== -1 ? r[lIdx] : "";
          return wVal !== "" || lVal !== "" ? `${wVal || 0} / ${lVal || 0}` : "";
        },
        true
      );
    } catch {
      // Optional secondary tabs
    }

    foods = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const name = String(r[colMap.name] || "").trim();
      if (!name) continue;
      if (/^(total|average|overall|summary)$/i.test(name)) continue;

      const qtyLabel = colMap.qtyLabel !== -1 ? String(r[colMap.qtyLabel] ?? "").trim() : "";
      const qtyGrams = colMap.qtyGrams !== -1 ? parseNum(r[colMap.qtyGrams], null) : null;
      const freq = colMap.freq !== -1 ? parseNum(r[colMap.freq], null) : null;
      const nutri = String(r[colMap.nutri] || "B").trim().toUpperCase();
      const yuka = parseNum(r[colMap.yuka], 0);
      const off = parseNum(r[colMap.off], 0);
      const epi = parseNum(r[colMap.epi], 50);
      const sheetHealth = colMap.healthScore !== -1 ? parseNum(r[colMap.healthScore], null) : null;
      const healthScore = sheetHealth !== null ? sheetHealth : computeHealthScore(nutri, yuka, off, epi);
      const weeklyGrams = colMap.weeklyGrams !== -1
        ? parseNum(r[colMap.weeklyGrams], (qtyGrams ?? 0) * (freq ?? 0))
        : (qtyGrams ?? 0) * (freq ?? 0);
      const impact = colMap.impact !== -1 ? parseNum(r[colMap.impact], 0) : 0;

      const extra = extraByName.get(name.toLowerCase()) || {};
      const metrics = { ...extra };

      Object.entries(nutrientColIndices).forEach(([key, idx]) => {
        if (idx !== -1) {
          const v = parseNum(r[idx], null);
          if (v !== null) metrics[key] = v;
        }
      });

      Object.entries(energyColIndices).forEach(([key, idx]) => {
        if (idx !== -1) {
          const v = parseNum(r[idx], null);
          if (v !== null) {
            metrics[key] = key === "sodium" && headers[idx]?.includes("salt") ? v * 400 : v;
          }
        }
      });

      foods.push({
        rowNumber: i + 1,
        name,
        qtyLabel,
        qtyGrams,
        freq,
        nutri,
        yuka,
        off,
        epi,
        healthScore,
        weeklyGrams,
        impact,
        metrics
      });
    }

    if (!coverageRows.length && foods.length) {
      coverageRows = Object.entries(WEEKLY_NUTRIENT_TARGETS).map(([key, cfg]) => {
        const weeklyIntake = nutrientTabTotals && nutrientTabTotals[key] !== undefined
          ? nutrientTabTotals[key]
          : foods.reduce((sum, f) => sum + (parseNum(f.metrics?.[key], 0) || 0), 0);
        return {
          name: cfg.label,
          score: (weeklyIntake / cfg.target) * 100,
          meta: `${weeklyIntake.toFixed(2)} / ${cfg.target} ${cfg.unit}`
        };
      });
    }

    if (!guardrailRows.length && foods.length) {
      guardrailRows = Object.entries(WEEKLY_ENERGY_TARGETS).map(([key, cfg]) => {
        const weeklyIntake = energyTabTotals && energyTabTotals[key] !== undefined
          ? energyTabTotals[key]
          : foods.reduce((sum, f) => sum + (parseNum(f.metrics?.[key], 0) || 0), 0);
        const adherence = weeklyIntake <= 0 ? 100 : Math.min(100, (cfg.target / weeklyIntake) * 100);
        return {
          name: cfg.label,
          score: adherence,
          meta: `${weeklyIntake.toFixed(2)} / ${cfg.target} ${cfg.unit}`
        };
      });
    }

    renderDashboard();
    renderCatalog();
    if (activeBreakdownPanels.coverage) renderBreakdownPanel("coverage");
    if (activeBreakdownPanels.guardrail) renderBreakdownPanel("guardrail");

    if (selectedFoodName) {
      const updatedSelected = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
      if (updatedSelected) {
        renderDetailPanel(updatedSelected);
      } else {
        closeDetailPanel();
      }
    }

    setText("syncStatus", `Synced ${foods.length} items • ${new Date().toLocaleTimeString()}`);
  } catch (err) {
    setText("syncStatus", err.message);
  }
}

function renderDashboard() {
  setText("totalItems", String(foods.length));
  setText("foodCount", String(foods.length));

  const kpis = computeDashboardIndicators(foods, coverageRows, guardrailRows, sheetDashboardOverrides);

  setKpiValue(
    "overallHealthScore",
    kpis.overallHealthScore,
    kpis.overallHealthScore !== null ? kpis.overallHealthScore.toFixed(1) : "—",
    kpiTierClass(kpis.overallHealthScore)
  );
  setKpiValue(
    "foodQualityScore",
    kpis.foodQualityScore,
    kpis.foodQualityScore !== null ? kpis.foodQualityScore.toFixed(1) : "—",
    kpiTierClass(kpis.foodQualityScore)
  );
  setKpiValue(
    "nutrientCompletenessScore",
    kpis.nutrientCompleteness,
    kpis.nutrientCompleteness !== null ? `${kpis.nutrientCompleteness.toFixed(1)}%` : "—",
    kpiTierClass(kpis.nutrientCompleteness)
  );
  setKpiValue(
    "guardrailScore",
    kpis.guardrailScore,
    kpis.guardrailScore !== null ? `${kpis.guardrailScore.toFixed(1)}%` : "—",
    kpiTierClass(kpis.guardrailScore)
  );
  setKpiValue(
    "servingsPerDay",
    kpis.servingsPerDay,
    kpis.servingsPerDay !== null ? kpis.servingsPerDay.toFixed(1) : "—",
    servingsTierClass(kpis.servingsPerDay)
  );

  renderTopDrivers();
}

function renderTopDrivers() {
  const metric = topSortState.metric || "impact";
  const dir = topSortState.dir || "desc";
  const factor = dir === "asc" ? 1 : -1;

  const top10 = [...foods]
    .sort((a, b) => ((metric === "healthScore" ? a.healthScore : a.impact) - (metric === "healthScore" ? b.healthScore : b.impact)) * factor)
    .slice(0, 10);

  const listNode = el("topFoodsList");
  if (!listNode) return;

  listNode.innerHTML = top10.length
    ? top10
        .map((f, idx) => {
          const impactVal = Number(f.impact) || 0;
          const badgeVal = metric === "healthScore" ? Number(f.healthScore) || 0 : impactVal;
          return `
            <div class="food-item">
              <div>
                <strong>#${idx + 1} ${escapeHtml(f.name)}</strong>
                <div class="food-meta">Nutri ${escapeHtml(f.nutri)} • Yuka ${f.yuka} • OFF ${f.off} • Epi ${f.epi}${f.weeklyGrams ? ` • ${Number(f.weeklyGrams).toFixed(1)}g/wk` : ""}</div>
              </div>
              <span class="badge ${scoreBadgeClass(badgeVal)}" title="${metric === "healthScore" ? "Health Score" : "Dietary Impact"}">${badgeVal.toFixed(1)}</span>
            </div>
          `;
        })
        .join("")
    : `<p class="hint">No food rows loaded yet.</p>`;
}

function syncColumnControls() {
  const activeSet = new Set(columnPrefs.cols);
  document.querySelectorAll('#columnToggles input[type="checkbox"]').forEach((cb) => {
    cb.checked = activeSet.has(cb.dataset.col);
  });

  const qBtn = el("toggleQuantitiesGroupBtn");
  if (qBtn) {
    qBtn.setAttribute("aria-pressed", String(columnPrefs.showQuantitiesGroup));
    qBtn.classList.toggle("active", columnPrefs.showQuantitiesGroup);
  }
  if (el("toggleNutrientsGroup")) {
    el("toggleNutrientsGroup").checked = columnPrefs.showNutrientsGroup;
  }
  if (el("toggleEnergyGroup")) {
    el("toggleEnergyGroup").checked = columnPrefs.showEnergyGroup;
  }
}

function getVisibleColumns() {
  const activeSet = new Set(columnPrefs.cols);
  const cols = [];
  if (columnPrefs.showQuantitiesGroup) {
    cols.push(...QUANTITY_GROUP_COLUMNS);
  }
  cols.push(...CORE_COLUMNS.filter((c) => activeSet.has(c.key)));
  if (columnPrefs.showNutrientsGroup) {
    cols.push(...NUTRIENT_COLUMNS.map((c) => ({ ...c, sortable: true, editable: false, isExtra: true })));
  }
  if (columnPrefs.showEnergyGroup) {
    cols.push(...ENERGY_COLUMNS.map((c) => ({ ...c, sortable: true, editable: false, isExtra: true })));
  }
  return cols;
}

function getThresholdFilter(opId, valId) {
  const op = el(opId)?.value || "any";
  const rawVal = el(valId)?.value;
  if (op === "any" || rawVal === "" || rawVal === null || rawVal === undefined) {
    return null;
  }
  const num = parseFloat(rawVal);
  if (!Number.isFinite(num)) return null;
  return { op, num };
}

function matchesThreshold(value, filter) {
  if (!filter) return true;
  if (value === null || value === undefined || !Number.isFinite(value)) return false;
  if (filter.op === "gte") return value >= filter.num;
  if (filter.op === "lte") return value <= filter.num;
  return true;
}

function updateFilterBadges(filters) {
  const setBadge = (id, text) => {
    const badge = el(id);
    if (!badge) return;
    if (text) {
      badge.textContent = text;
      badge.classList.remove("hidden");
    } else {
      badge.textContent = "";
      badge.classList.add("hidden");
    }
  };

  setBadge("badgeNutri", filters.nutri !== "ALL" ? `= ${filters.nutri}` : "");
  setBadge("badgeYuka", filters.yuka ? `${filters.yuka.op === "gte" ? ">=" : "<="} ${filters.yuka.num}` : "");
  setBadge("badgeOff", filters.off ? `${filters.off.op === "gte" ? ">=" : "<="} ${filters.off.num}` : "");
  setBadge("badgeEpi", filters.epi ? `${filters.epi.op === "gte" ? ">=" : "<="} ${filters.epi.num}` : "");
  setBadge("badgeHealth", filters.healthScore ? `${filters.healthScore.op === "gte" ? ">=" : "<="} ${filters.healthScore.num}` : "");
  setBadge("badgeImpact", filters.impact ? `${filters.impact.op === "gte" ? ">=" : "<="} ${filters.impact.num}` : "");
}

function getSortLabel(key) {
  if (key === "name") return "Product Name";
  const allCols = [...QUANTITY_GROUP_COLUMNS, ...CORE_COLUMNS, ...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS];
  const found = allCols.find((c) => c.key === key);
  return found ? found.label : "Health Score";
}

function syncSortUi() {
  const arrow = sortState.dir === "asc" ? "↑" : "↓";
  const label = getSortLabel(sortState.key);
  if (el("sortSummaryBadge")) {
    el("sortSummaryBadge").innerHTML = `<strong>${escapeHtml(label)} ${arrow}</strong>`;
  }
  if (el("sortDirBtn")) {
    el("sortDirBtn").dataset.dir = sortState.dir;
    el("sortDirBtn").textContent = `${arrow} ${sortState.dir === "asc" ? "Asc" : "Desc"}`;
  }
}

function getFoodSortValue(food, key) {
  switch (key) {
    case "name":
      return String(food.name || "").toLowerCase();
    case "qtyLabel":
      return String(food.qtyLabel || "").toLowerCase();
    case "qtyGrams":
      return food.qtyGrams ?? -Infinity;
    case "freq":
      return food.freq ?? -Infinity;
    case "weeklyGrams":
      return food.weeklyGrams ?? -Infinity;
    case "nutri":
      return NUTRI_MAP[String(food.nutri || "").toUpperCase()] ?? -1;
    case "yuka":
      return food.yuka ?? -Infinity;
    case "off":
      return food.off ?? -Infinity;
    case "epi":
      return food.epi ?? -Infinity;
    case "healthScore":
      return food.healthScore ?? -Infinity;
    case "impact":
      return food.impact ?? -Infinity;
    default: {
      const mVal = food.metrics?.[key];
      return mVal !== undefined && mVal !== null && Number.isFinite(Number(mVal)) ? Number(mVal) : -Infinity;
    }
  }
}

function renderColumnCell(food, col) {
  const isEditing = editingRowNumber === food.rowNumber;

  if (isEditing && col.editable) {
    if (col.key === "qtyLabel") {
      return `<td><input type="text" class="inline-input" data-edit-field="qtyLabel" value="${escapeAttr(food.qtyLabel ?? "")}" placeholder="e.g., 150g" /></td>`;
    }
    if (col.key === "qtyGrams") {
      return `<td><input type="number" step="any" min="0" class="inline-input inline-input-num" data-edit-field="qtyGrams" value="${escapeAttr(food.qtyGrams ?? "")}" /></td>`;
    }
    if (col.key === "freq") {
      return `<td><input type="number" step="any" min="0" class="inline-input inline-input-num" data-edit-field="freq" value="${escapeAttr(food.freq ?? "")}" /></td>`;
    }
    if (col.key === "nutri") {
      const curr = String(food.nutri || "B").toUpperCase();
      return `
        <td>
          <select class="inline-input" data-edit-field="nutri">
            ${["A", "B", "C", "D", "E"]
              .map((g) => `<option value="${g}" ${curr === g ? "selected" : ""}>${g}</option>`)
              .join("")}
          </select>
        </td>
      `;
    }
    if (col.key === "yuka") {
      return `<td><input type="number" min="0" max="100" step="1" class="inline-input inline-input-num" data-edit-field="yuka" value="${escapeAttr(food.yuka ?? 0)}" /></td>`;
    }
    if (col.key === "off") {
      return `<td><input type="number" min="0" max="100" step="1" class="inline-input inline-input-num" data-edit-field="off" value="${escapeAttr(food.off ?? 0)}" /></td>`;
    }
    if (col.key === "epi") {
      return `<td><input type="number" min="0" max="100" step="1" class="inline-input inline-input-num" data-edit-field="epi" value="${escapeAttr(food.epi ?? 50)}" /></td>`;
    }
  }

  switch (col.key) {
    case "qtyLabel":
      return `<td>${escapeHtml(food.qtyLabel || "—")}</td>`;
    case "qtyGrams":
      return `<td>${food.qtyGrams !== null && food.qtyGrams !== undefined ? escapeHtml(String(food.qtyGrams)) : "—"}</td>`;
    case "freq":
      return `<td>${food.freq !== null && food.freq !== undefined ? escapeHtml(String(food.freq)) : "—"}</td>`;
    case "weeklyGrams":
      return `<td class="readonly-cell">${Number(food.weeklyGrams || 0).toFixed(1)}</td>`;
    case "nutri":
      return `<td><span class="badge">${escapeHtml(food.nutri)}</span></td>`;
    case "yuka":
      return `<td>${escapeHtml(String(food.yuka))}</td>`;
    case "off":
      return `<td>${escapeHtml(String(food.off))}</td>`;
    case "epi":
      return `<td>${escapeHtml(String(food.epi))}</td>`;
    case "healthScore":
      return `<td class="readonly-cell"><span class="badge ${scoreBadgeClass(food.healthScore)}">${food.healthScore.toFixed(1)}</span></td>`;
    case "impact":
      return `<td class="readonly-cell">${food.impact.toFixed(2)}</td>`;
    default: {
      const val = food.metrics?.[col.key];
      return `<td class="readonly-cell">${val !== undefined && val !== null ? escapeHtml(String(val)) : "—"}</td>`;
    }
  }
}

function syncTopScrollbar() {
  const topBar = el("topScrollBar");
  const topInner = el("topScrollInner");
  const wrap = el("foodList")?.querySelector(".table-wrap");
  const table = wrap?.querySelector("table");
  if (!topBar || !topInner || !wrap || !table) {
    topBar?.classList.add("hidden");
    return;
  }

  const overflow = table.scrollWidth - wrap.clientWidth;
  if (overflow > 4) {
    topInner.style.width = `${table.scrollWidth}px`;
    topBar.classList.remove("hidden");
    topBar.scrollLeft = wrap.scrollLeft;
  } else {
    topBar.classList.add("hidden");
  }
}

function renderCatalog() {
  syncColumnControls();

  const visibleCols = getVisibleColumns();
  const visibleKeys = new Set(["name", ...visibleCols.map((c) => c.key)]);
  if (!visibleKeys.has(sortState.key)) {
    sortState.key = "healthScore";
  }

  syncSortUi();

  const q = (el("searchInput")?.value || "").trim().toLowerCase();
  const filters = {
    nutri: el("filterNutri")?.value || "ALL",
    yuka: getThresholdFilter("opYuka", "valYuka"),
    off: getThresholdFilter("opOff", "valOff"),
    epi: getThresholdFilter("opEpi", "valEpi"),
    healthScore: getThresholdFilter("opHealth", "valHealth"),
    impact: getThresholdFilter("opImpact", "valImpact")
  };

  updateFilterBadges(filters);

  const filtered = foods.filter((f) => {
    const matchesSearch = !q || f.name.toLowerCase().includes(q);
    const matchesNutri = filters.nutri === "ALL" || f.nutri === filters.nutri;
    return (
      matchesSearch &&
      matchesNutri &&
      matchesThreshold(f.yuka, filters.yuka) &&
      matchesThreshold(f.off, filters.off) &&
      matchesThreshold(f.epi, filters.epi) &&
      matchesThreshold(f.healthScore, filters.healthScore) &&
      matchesThreshold(f.impact, filters.impact)
    );
  });

  const dirFactor = sortState.dir === "asc" ? 1 : -1;
  const sorted = [...filtered].sort((a, b) => {
    const va = getFoodSortValue(a, sortState.key);
    const vb = getFoodSortValue(b, sortState.key);
    if (typeof va === "string" || typeof vb === "string") {
      return String(va).localeCompare(String(vb)) * dirFactor;
    }
    return (va - vb) * dirFactor;
  });

  setText("filteredCount", `Showing ${sorted.length} of ${foods.length} foods`);

  if (!sorted.length) {
    el("foodList").innerHTML = `<p class="hint">No matching foods found.</p>`;
    syncTopScrollbar();
    return;
  }

  const arrow = sortState.dir === "asc" ? "↑" : "↓";
  const nameSorted = sortState.key === "name";

  const headersHtml = `
    <th class="sortable-col ${nameSorted ? "sorted-col" : ""}" data-sort-key="name">
      Product<span class="sort-indicator">${nameSorted ? arrow : "↕"}</span>
    </th>
    ${visibleCols
      .map((c) => {
        const isSorted = c.sortable && sortState.key === c.key;
        const cls = [c.sortable ? "sortable-col" : "", isSorted ? "sorted-col" : ""].filter(Boolean).join(" ");
        const indicator = c.sortable ? `<span class="sort-indicator">${isSorted ? arrow : "↕"}</span>` : "";
        return `<th class="${cls}" ${c.sortable ? `data-sort-key="${escapeAttr(c.key)}"` : ""}>${escapeHtml(c.label)}${indicator}</th>`;
      })
      .join("")}
    <th>Actions</th>
  `;

  const rowsHtml = sorted
    .map((f) => {
      const isSelected = selectedFoodName && normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName);
      const isEditing = editingRowNumber === f.rowNumber;
      const isSaving = savingRowNumber === f.rowNumber;

      const nameCell = isEditing
        ? `<td><input type="text" class="inline-input inline-input-name" data-edit-field="name" value="${escapeAttr(f.name)}" /></td>`
        : `<td><strong>${escapeHtml(f.name)}</strong></td>`;

      const actionCell = isEditing
        ? `
          <td class="row-actions">
            <button type="button" class="btn btn-primary btn-sm save-row-btn" data-row="${f.rowNumber}" ${isSaving ? "disabled" : ""}>
              ${isSaving ? "Saving..." : "Save"}
            </button>
            <button type="button" class="btn btn-ghost btn-sm cancel-edit-btn" data-row="${f.rowNumber}" ${isSaving ? "disabled" : ""}>
              Cancel
            </button>
          </td>
        `
        : `
          <td>
            <button type="button" class="btn btn-ghost btn-sm edit-row-btn" data-row="${f.rowNumber}" title="Edit allowed fields">
              Edit
            </button>
          </td>
        `;

      return `
        <tr class="clickable-row ${isSelected ? "selected-row" : ""}" data-food-name="${escapeAttr(f.name)}">
          ${nameCell}
          ${visibleCols.map((c) => renderColumnCell(f, c)).join("")}
          ${actionCell}
        </tr>
      `;
    })
    .join("");

  el("foodList").innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr>${headersHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  const wrap = el("foodList").querySelector(".table-wrap");
  if (wrap && !wrap.dataset.scrollBound) {
    wrap.dataset.scrollBound = "1";
    wrap.addEventListener("scroll", () => {
      if (syncingTableScroll) return;
      syncingTopScroll = true;
      if (el("topScrollBar")) el("topScrollBar").scrollLeft = wrap.scrollLeft;
      syncingTopScroll = false;
    });
  }

  requestAnimationFrame(syncTopScrollbar);
}

async function saveRowEdits(rowNumber) {
  const food = foods.find((item) => item.rowNumber === rowNumber);
  if (!food) return;

  const rowEl = Array.from(el("foodList").querySelectorAll("tr")).find((tr) =>
    tr.querySelector(`[data-row="${rowNumber}"]`)
  );
  if (!rowEl) return;

  const nameInput = rowEl.querySelector('[data-edit-field="name"]');
  const qtyLabelInput = rowEl.querySelector('[data-edit-field="qtyLabel"]');
  const qtyGramsInput = rowEl.querySelector('[data-edit-field="qtyGrams"]');
  const freqInput = rowEl.querySelector('[data-edit-field="freq"]');
  const nutriSelect = rowEl.querySelector('[data-edit-field="nutri"]');
  const yukaInput = rowEl.querySelector('[data-edit-field="yuka"]');
  const offInput = rowEl.querySelector('[data-edit-field="off"]');
  const epiInput = rowEl.querySelector('[data-edit-field="epi"]');

  const updatedName = (nameInput ? nameInput.value : food.name).trim();
  if (!updatedName) {
    setText("syncStatus", "Product Name cannot be empty.");
    return;
  }

  const updatedQtyLabel = qtyLabelInput ? qtyLabelInput.value.trim() : food.qtyLabel;
  const updatedQtyGrams = qtyGramsInput ? parseNum(qtyGramsInput.value, null) : food.qtyGrams;
  const updatedFreq = freqInput ? parseNum(freqInput.value, null) : food.freq;
  const updatedNutri = (nutriSelect ? nutriSelect.value : food.nutri).toUpperCase();
  const updatedYuka = yukaInput ? parseNum(yukaInput.value, food.yuka) : food.yuka;
  const updatedOff = offInput ? parseNum(offInput.value, food.off) : food.off;
  const updatedEpi = epiInput ? parseNum(epiInput.value, food.epi) : food.epi;

  try {
    savingRowNumber = rowNumber;
    setText("syncStatus", `Saving "${updatedName}"...`);
    renderCatalog();

    const sheetEscaped = `'${config.sheetName.replace(/'/g, "''")}'`;
    const headerData = await sheetsApiRequest(`/values/${encodeURIComponent(`${sheetEscaped}!A1:Z1`)}`);
    const headers = (headerData.values?.[0] || []).map(normalizeHeader);

    const updates = [];
    const setCellIfColumnExists = (colIdx, value) => {
      if (colIdx === -1) return;
      const colLetter = indexToColumnLetter(colIdx);
      updates.push({
        range: `${sheetEscaped}!${colLetter}${rowNumber}`,
        values: [[value]]
      });
    };

    const nameCol = findColIndex(headers, ["product name", "food", "name", "item"]);
    const qtyLabelCol = findExactColIndex(headers, ["quantity", "serving", "portion"]) !== -1
      ? findExactColIndex(headers, ["quantity", "serving", "portion"])
      : findColIndex(headers, ["quantity"]);
    const qtyGramsCol = findColIndex(headers, ["quantity (grams)", "grams", "portion size (grams)", "qty (g)"]);
    const freqCol = findColIndex(headers, ["frequency (per week)", "frequency", "weekly frequency", "times/wk"]);
    const nutriCol = findColIndex(headers, ["nutri", "nutriscore", "nutri-score"]);
    const yukaCol = findColIndex(headers, ["yuka"]);
    const offCol = findColIndex(headers, ["off"]);
    const epiCol = findColIndex(headers, ["epi score", "epi"]);

    setCellIfColumnExists(nameCol, updatedName);
    if (qtyLabelInput) setCellIfColumnExists(qtyLabelCol, updatedQtyLabel);
    if (qtyGramsInput) setCellIfColumnExists(qtyGramsCol, updatedQtyGrams ?? "");
    if (freqInput) setCellIfColumnExists(freqCol, updatedFreq ?? "");
    if (nutriSelect) setCellIfColumnExists(nutriCol, updatedNutri);
    if (yukaInput) setCellIfColumnExists(yukaCol, updatedYuka ?? 0);
    if (offInput) setCellIfColumnExists(offCol, updatedOff ?? 0);
    if (epiInput) setCellIfColumnExists(epiCol, updatedEpi ?? 50);

    if (updates.length) {
      await sheetsApiRequest("/values:batchUpdate", {
        method: "POST",
        body: JSON.stringify({
          valueInputOption: "USER_ENTERED",
          data: updates
        })
      });
    }

    if (selectedFoodName && normalizeFoodKey(selectedFoodName) === normalizeFoodKey(food.name)) {
      selectedFoodName = updatedName;
    }

    editingRowNumber = null;
    savingRowNumber = null;
    await fetchSheetData();
  } catch (err) {
    savingRowNumber = null;
    setText("syncStatus", `Save failed: ${err.message}`);
    renderCatalog();
  }
}

function renderGalleryViewer(photos, foodName) {
  const galleryEl = el("detailPhotoGallery");
  const placeholderEl = el("detailPhotoPlaceholder");

  activeGalleryPhotos = photos || [];
  if (!activeGalleryPhotos.length) {
    activeGalleryIndex = 0;
    galleryEl.classList.add("hidden");
    galleryEl.innerHTML = "";
    placeholderEl.classList.remove("hidden");
    return;
  }

  if (activeGalleryIndex >= activeGalleryPhotos.length) {
    activeGalleryIndex = 0;
  }

  const current = activeGalleryPhotos[activeGalleryIndex];
  const hasMultiple = activeGalleryPhotos.length > 1;

  placeholderEl.classList.add("hidden");
  galleryEl.classList.remove("hidden");
  galleryEl.innerHTML = `
    <div class="detail-photo-stage">
      <button type="button" id="detailPhotoPrevBtn" class="detail-nav-btn detail-nav-prev ${hasMultiple ? "" : "hidden"}" title="Previous photo">‹</button>
      <img id="detailPhotoImg" src="${escapeAttr(current.src)}" alt="${escapeAttr(foodName)}" class="detail-photo-img" title="Click to enlarge" />
      <button type="button" id="detailPhotoNextBtn" class="detail-nav-btn detail-nav-next ${hasMultiple ? "" : "hidden"}" title="Next photo">›</button>
    </div>
    <div class="detail-photo-meta">
      <span class="detail-photo-caption">${escapeHtml(current.label || foodName)}</span>
      <span class="detail-photo-counter">${activeGalleryIndex + 1} / ${activeGalleryPhotos.length}</span>
    </div>
    ${
      hasMultiple
        ? `<div class="detail-thumb-strip">
            ${activeGalleryPhotos
              .map(
                (p, idx) => `
                  <button type="button" class="detail-thumb-btn ${idx === activeGalleryIndex ? "active" : ""}" data-thumb-idx="${idx}" title="${escapeAttr(p.label || `Photo ${idx + 1}`)}">
                    <img src="${escapeAttr(p.src)}" alt="${escapeAttr(foodName)} ${idx + 1}" />
                  </button>
                `
              )
              .join("")}
          </div>`
        : ""
    }
  `;

  el("detailPhotoImg")?.addEventListener("click", () => openPhotoLightbox(activeGalleryIndex, foodName));
  el("detailPhotoPrevBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    activeGalleryIndex = (activeGalleryIndex - 1 + activeGalleryPhotos.length) % activeGalleryPhotos.length;
    renderGalleryViewer(activeGalleryPhotos, foodName);
  });
  el("detailPhotoNextBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    activeGalleryIndex = (activeGalleryIndex + 1) % activeGalleryPhotos.length;
    renderGalleryViewer(activeGalleryPhotos, foodName);
  });
  galleryEl.querySelectorAll(".detail-thumb-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      activeGalleryIndex = Number(btn.dataset.thumbIdx) || 0;
      renderGalleryViewer(activeGalleryPhotos, foodName);
    });
  });
}

function syncLightboxViewer() {
  const modal = el("photoLightboxModal");
  if (!modal || modal.classList.contains("hidden") || !activeGalleryPhotos.length) return;
  const current = activeGalleryPhotos[activeGalleryIndex];
  const hasMultiple = activeGalleryPhotos.length > 1;
  el("photoLightboxImg").src = current.src;
  el("photoLightboxImg").alt = current.label || selectedFoodName || "Product photo";
  el("photoLightboxCaption").textContent = current.label || selectedFoodName || "";
  el("photoLightboxCounter").textContent = `${activeGalleryIndex + 1} / ${activeGalleryPhotos.length}`;
  el("lightboxPrevBtn").classList.toggle("hidden", !hasMultiple);
  el("lightboxNextBtn").classList.toggle("hidden", !hasMultiple);
}

function openPhotoLightbox(index = 0, foodName = "") {
  if (!activeGalleryPhotos.length) return;
  activeGalleryIndex = Math.max(0, Math.min(index, activeGalleryPhotos.length - 1));
  if (foodName) selectedFoodName = foodName;
  el("photoLightboxModal").classList.remove("hidden");
  syncLightboxViewer();
}

function closePhotoLightbox() {
  el("photoLightboxModal")?.classList.add("hidden");
}

async function renderDetailPanel(food) {
  selectedFoodName = food.name;
  el("catalogLayout").classList.add("has-detail");
  el("productDetailPanel").classList.remove("hidden");

  setText("detailProductName", food.name);
  setText("detailSubMeta", `Row ${food.rowNumber} • Nutri ${food.nutri} • Health ${food.healthScore.toFixed(1)}`);

  const manualList = getManualPhotosForFood(food.name);
  el("detailPhotoUrlInput").value = manualList[manualList.length - 1] || "";
  setText(
    "detailPhotoStatus",
    manualList.length ? `${manualList.length} saved photo(s) for this item.` : "Checking Drive / local photos..."
  );

  const manualEntries = manualList.map((raw, idx) => ({
    src: resolvePhotoUrl(raw),
    label: manualList.length > 1 ? `Saved photo ${idx + 1}` : "Saved photo"
  }));
  renderGalleryViewer(manualEntries, food.name);

  if (accessToken) {
    const driveMatches = await findDrivePhotosByPrefix(food.name);
    if (normalizeFoodKey(selectedFoodName) !== normalizeFoodKey(food.name)) return;
    const seen = new Set(manualEntries.map((m) => m.src));
    const merged = [...manualEntries];
    driveMatches.forEach((d) => {
      if (!seen.has(d.src)) {
        seen.add(d.src);
        merged.push(d);
      }
    });
    renderGalleryViewer(merged, food.name);
    if (merged.length) {
      setText(
        "detailPhotoStatus",
        `${merged.length} photo(s) available (${manualEntries.length} saved, ${driveMatches.length} from Drive).`
      );
    } else {
      setText("detailPhotoStatus", `No matching files found for "${toSlugPrefix(food.name)}-1...".`);
    }
  } else if (!manualEntries.length) {
    setText("detailPhotoStatus", "Add a photo URL/upload or sign in to load Drive images.");
  }

  const infoRows = [
    ["Quantity (Label)", food.qtyLabel || "—"],
    ["Quantity (grams)", food.qtyGrams !== null && food.qtyGrams !== undefined ? String(food.qtyGrams) : "—"],
    ["Frequency / wk", food.freq !== null && food.freq !== undefined ? String(food.freq) : "—"],
    ["Weekly Qty (g)", Number(food.weeklyGrams || 0).toFixed(1)],
    ["Nutri-Score", food.nutri],
    ["Yuka Score", String(food.yuka)],
    ["OFF Score", String(food.off)],
    ["Epi Score", String(food.epi)],
    ["Health Score", food.healthScore.toFixed(2)],
    ["Dietary Impact", food.impact.toFixed(2)],
    ...NUTRIENT_COLUMNS.map((c) => [
      c.label,
      food.metrics?.[c.key] !== undefined && food.metrics?.[c.key] !== null ? String(food.metrics[c.key]) : "—"
    ]),
    ...ENERGY_COLUMNS.map((c) => [
      c.label,
      food.metrics?.[c.key] !== undefined && food.metrics?.[c.key] !== null ? String(food.metrics[c.key]) : "—"
    ])
  ];

  el("detailInfoTableWrap").innerHTML = `
    <table class="detail-table">
      <tbody>
        ${infoRows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}
      </tbody>
    </table>
  `;

  renderCatalog();
}

function closeDetailPanel() {
  selectedFoodName = null;
  activeGalleryPhotos = [];
  activeGalleryIndex = 0;
  closePhotoLightbox();
  el("productDetailPanel")?.classList.add("hidden");
  el("catalogLayout")?.classList.remove("has-detail");
  renderCatalog();
}

function indexToColumnLetter(idx) {
  let letter = "";
  let num = idx + 1;
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

async function appendToSheetTab(tabName, rowValues) {
  const escaped = `'${tabName.replace(/'/g, "''")}'!A:Z`;
  await sheetsApiRequest(`/values/${encodeURIComponent(escaped)}:append?valueInputOption=USER_ENTERED`, {
    method: "POST",
    body: JSON.stringify({ values: [rowValues] })
  });
}

async function upsertLookupRow(tabName, productName, colValueMap) {
  const escapedTab = `'${tabName.replace(/'/g, "''")}'`;
  const existing = await sheetsApiRequest(`/values/${encodeURIComponent(`${escapedTab}!A1:Z200`)}`);
  const rows = existing.values || [];
  if (!rows.length) return;

  const headers = rows[0].map(normalizeHeader);
  const nameIdx = findColIndex(headers, ["product name", "food", "name", "item"]);
  if (nameIdx === -1) return;

  const targetKey = productName.trim().toLowerCase();
  let matchingRowIdx = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][nameIdx] || "").trim().toLowerCase() === targetKey) {
      matchingRowIdx = i;
      break;
    }
  }

  const rowArr = matchingRowIdx !== -1 ? [...rows[matchingRowIdx]] : new Array(headers.length).fill("");
  while (rowArr.length < headers.length) rowArr.push("");
  rowArr[nameIdx] = productName;

  Object.entries(colValueMap).forEach(([fieldKey, val]) => {
    if (val === null || val === undefined || val === "") return;
    const allDefs = [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS];
    const def = allDefs.find((d) => d.key === fieldKey);
    if (!def) return;
    const idx = findColIndex(headers, def.aliases);
    if (idx !== -1) {
      rowArr[idx] = val;
    }
  });

  if (matchingRowIdx !== -1) {
    const rowNum = matchingRowIdx + 1;
    const lastColLetter = indexToColumnLetter(headers.length - 1);
    await sheetsApiRequest(`/values/${encodeURIComponent(`${escapedTab}!A${rowNum}:${lastColLetter}${rowNum}`)}?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      body: JSON.stringify({ values: [rowArr] })
    });
  } else {
    await appendToSheetTab(tabName, rowArr);
  }
}

async function handleAddFood(e) {
  e.preventDefault();
  try {
    const name = el("fName").value.trim();
    const qtyLabel = el("fQtyLabel").value.trim();
    const grams = parseNum(el("fGrams").value, 100);
    const freq = parseNum(el("fFreq").value, 1);
    const nutri = el("fNutri").value;
    const yuka = parseNum(el("fYuka").value, 0);
    const off = parseNum(el("fOff").value, 0);
    const epi = parseNum(el("fEpi").value, 50);
    const healthScore = computeHealthScore(nutri, yuka, off, epi);
    const weeklyQty = (grams || 0) * (freq || 0);

    const nutrientsData = {
      fiber: parseNum(el("nFiber").value, null),
      protein: parseNum(el("nProtein").value, null),
      potassium: parseNum(el("nPotassium").value, null),
      magnesium: parseNum(el("nMagnesium").value, null),
      calcium: parseNum(el("nCalcium").value, null),
      iron: parseNum(el("nIron").value, null),
      vitC: parseNum(el("nVitC").value, null),
      vitA: parseNum(el("nVitA").value, null),
      vitB12: parseNum(el("nVitB12").value, null)
    };

    const saltG = parseNum(el("gSalt").value, null);
    const computedSodiumMg = saltG !== null ? Math.round(saltG * 400) : null;

    const guardrailsData = {
      calories: parseNum(el("gCalories").value, null),
      totalFat: parseNum(el("gTotalFat").value, null),
      satFat: parseNum(el("gSatFat").value, null),
      carbs: parseNum(el("gCarbs").value, null),
      sugars: parseNum(el("gSugars").value, null),
      sodium: computedSodiumMg
    };

    setText("offStatus", "Saving to Google Sheet...");

    const sheetEscaped = `'${config.sheetName.replace(/'/g, "''")}'`;
    const headerRes = await sheetsApiRequest(`/values/${encodeURIComponent(`${sheetEscaped}!A1:Z1`)}`);
    const headers = (headerRes.values?.[0] || []).map(normalizeHeader);

    const row = new Array(Math.max(headers.length, 11)).fill("");
    const putByHeader = (candidates, val) => {
      if (val === null || val === undefined) return;
      const idx = findColIndex(headers, candidates);
      if (idx !== -1) row[idx] = val;
    };

    putByHeader(["product name", "food", "name", "item"], name);
    if (qtyLabel) {
      const exactQtyIdx = findExactColIndex(headers, ["quantity", "serving", "portion"]);
      if (exactQtyIdx !== -1) row[exactQtyIdx] = qtyLabel;
    }
    putByHeader(["quantity (grams)", "grams", "portion size (grams)", "qty (g)"], grams);
    putByHeader(["frequency (per week)", "frequency", "weekly frequency", "times/wk"], freq);
    putByHeader(["weekly quantity", "weekly qty", "weekly grams"], weeklyQty);
    putByHeader(["nutri", "nutriscore", "nutri-score"], nutri);
    putByHeader(["yuka"], yuka);
    putByHeader(["off"], off);
    putByHeader(["epi score", "epi"], epi);
    putByHeader(["health score"], healthScore);

    if (!headers.length) {
      row[0] = name;
      row[1] = qtyLabel || `${grams}g`;
      row[2] = grams;
      row[3] = freq;
      row[4] = weeklyQty;
      row[5] = nutri;
      row[6] = yuka;
      row[7] = off;
      row[8] = epi;
      row[9] = healthScore;
    }

    await appendToSheetTab(config.sheetName, row);

    const hasNutrients = Object.values(nutrientsData).some((v) => v !== null);
    if (hasNutrients) {
      await upsertLookupRow("Nutrients", name, nutrientsData).catch(() => {});
    }

    const hasGuardrails = Object.values(guardrailsData).some((v) => v !== null);
    if (hasGuardrails) {
      await upsertLookupRow("Guardrails", name, guardrailsData).catch(() => {});
    }

    e.target.reset();
    el("fGrams").value = "100";
    el("fFreq").value = "1";
    el("fEpi").value = "50";
    updateSaltToSodiumHint();
    updatePreviewScore();
    setText("offStatus", `Saved "${name}" to ${config.sheetName}!`);
    await fetchSheetData();
  } catch (err) {
    setText("offStatus", err.message);
  }
}

function estimateYukaFromOff(product, offScore) {
  const nScore = parseNum(product?.nutriscore_score, null);
  const nova = parseNum(product?.nova_group, null);
  let est = offScore;
  if (nScore !== null) {
    est = Math.max(0, Math.min(100, Math.round(100 - (nScore + 15) * 1.4)));
  }
  if (nova === 4) est = Math.max(0, est - 15);
  else if (nova === 3) est = Math.max(0, est - 5);
  else if (nova === 1) est = Math.min(100, est + 5);
  return est;
}

async function lookupBarcode(code) {
  setText("offStatus", `Looking up barcode ${code} on Open Food Facts...`);
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`);
  const data = await res.json();
  if (data.status !== 1 || !data.product) {
    setText("offStatus", `Product not found for barcode ${code}. Enter details manually.`);
    return;
  }
  const p = data.product;
  const nutriments = p.nutriments || {};

  el("fName").value = p.product_name || p.product_name_en || "";
  if (p.quantity) {
    el("fQtyLabel").value = String(p.quantity).trim();
  }
  const grade = String(p.nutriscore_grade || "b").toUpperCase();
  if (NUTRI_MAP[grade] !== undefined) el("fNutri").value = grade;

  const offScore = p.nutriscore_score !== undefined
    ? Math.max(0, Math.min(100, Math.round(100 - (Number(p.nutriscore_score) + 15) * 1.5)))
    : 70;
  el("fOff").value = String(offScore);
  el("fYuka").value = String(estimateYukaFromOff(p, offScore));

  const setIfPresent = (inputId, val) => {
    const num = parseNum(val, null);
    if (num !== null && el(inputId)) {
      el(inputId).value = String(num);
    }
  };

  setIfPresent("nFiber", nutriments.fiber_100g ?? nutriments.fiber);
  setIfPresent("nProtein", nutriments.proteins_100g ?? nutriments.proteins);
  setIfPresent("nPotassium", nutriments.potassium_100g ? nutriments.potassium_100g * 1000 : null);
  setIfPresent("nMagnesium", nutriments.magnesium_100g ? nutriments.magnesium_100g * 1000 : null);
  setIfPresent("nCalcium", nutriments.calcium_100g ? nutriments.calcium_100g * 1000 : null);
  setIfPresent("nIron", nutriments.iron_100g ? nutriments.iron_100g * 1000 : null);
  setIfPresent("nVitC", nutriments["vitamin-c_100g"] ? nutriments["vitamin-c_100g"] * 1000 : null);
  setIfPresent("nVitA", nutriments["vitamin-a_100g"] ? nutriments["vitamin-a_100g"] * 1000000 : null);
  setIfPresent("nVitB12", nutriments["vitamin-b12_100g"] ? nutriments["vitamin-b12_100g"] * 1000000 : null);

  setIfPresent("gCalories", nutriments["energy-kcal_100g"] ?? nutriments["energy-kcal"]);
  setIfPresent("gTotalFat", nutriments.fat_100g ?? nutriments.fat);
  setIfPresent("gSatFat", nutriments["saturated-fat_100g"] ?? nutriments["saturated-fat"]);
  setIfPresent("gCarbs", nutriments.carbohydrates_100g ?? nutriments.carbohydrates);
  setIfPresent("gSugars", nutriments.sugars_100g ?? nutriments.sugars);

  const salt100g = parseNum(nutriments.salt_100g ?? nutriments.salt, null);
  const sodium100g = parseNum(nutriments.sodium_100g ?? nutriments.sodium, null);
  if (salt100g !== null && el("gSalt")) {
    el("gSalt").value = String(salt100g);
  } else if (sodium100g !== null && el("gSalt")) {
    el("gSalt").value = String(Number((sodium100g * 2.5).toFixed(3)));
  }

  updateSaltToSodiumHint();
  updatePreviewScore();
  setText("offStatus", `Loaded "${el("fName").value}" from Open Food Facts.`);
}

async function startScanner() {
  if (!window.Html5Qrcode) {
    setText("offStatus", "Barcode scanner library failed to load.");
    return;
  }
  el("reader").classList.remove("hidden");
  el("scanBarcodeBtn").classList.add("hidden");
  el("stopScanBtn").classList.remove("hidden");

  html5QrCode = new window.Html5Qrcode("reader");
  await html5QrCode.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: { width: 240, height: 140 } },
    async (decodedText) => {
      await stopScanner();
      await lookupBarcode(decodedText);
    },
    () => {}
  );
}

async function stopScanner() {
  if (html5QrCode) {
    try {
      await html5QrCode.stop();
      await html5QrCode.clear();
    } catch {
      // ignore
    }
    html5QrCode = null;
  }
  el("reader").classList.add("hidden");
  el("scanBarcodeBtn").classList.remove("hidden");
  el("stopScanBtn").classList.add("hidden");
}

function initEventListeners() {
  el("authBtn").addEventListener("click", () => ensureAuth(true).then(fetchSheetData).catch(() => {}));
  el("refreshBtn").addEventListener("click", () => fetchSheetData());

  el("nutrientKpiCard").addEventListener("click", () => toggleBreakdownPanel("coverage"));
  el("nutrientKpiCard").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleBreakdownPanel("coverage");
    }
  });

  el("guardrailKpiCard").addEventListener("click", () => toggleBreakdownPanel("guardrail"));
  el("guardrailKpiCard").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleBreakdownPanel("guardrail");
    }
  });

  document.querySelectorAll(".breakdown-close-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetId = btn.dataset.closePanel;
      if (targetId === "coverageRatioPanel") {
        activeBreakdownPanels.coverage = false;
        renderBreakdownPanel("coverage");
      } else if (targetId === "guardrailAdherencePanel") {
        activeBreakdownPanels.guardrail = false;
        renderBreakdownPanel("guardrail");
      }
    });
  });

  el("topMetricSelect").addEventListener("change", () => {
    topSortState.metric = el("topMetricSelect").value;
    renderTopDrivers();
  });

  el("topSortDirBtn").addEventListener("click", () => {
    topSortState.dir = topSortState.dir === "asc" ? "desc" : "asc";
    const arrow = topSortState.dir === "asc" ? "↑" : "↓";
    el("topSortDirBtn").dataset.dir = topSortState.dir;
    el("topSortDirBtn").textContent = `${arrow} ${topSortState.dir === "asc" ? "Asc" : "Desc"}`;
    renderTopDrivers();
  });

  ["searchInput", "filterNutri", "opYuka", "valYuka", "opOff", "valOff", "opEpi", "valEpi", "opHealth", "valHealth", "opImpact", "valImpact"].forEach((id) => {
    const node = el(id);
    if (!node) return;
    node.addEventListener("input", renderCatalog);
    node.addEventListener("change", renderCatalog);
  });

  el("sortDirBtn")?.addEventListener("click", () => {
    sortState.dir = sortState.dir === "asc" ? "desc" : "asc";
    renderCatalog();
  });

  el("resetFiltersBtn")?.addEventListener("click", () => {
    el("searchInput").value = "";
    el("filterNutri").value = "ALL";
    ["opYuka", "opOff", "opEpi", "opHealth", "opImpact"].forEach((id) => {
      if (el(id)) el(id).value = "any";
    });
    ["valYuka", "valOff", "valEpi", "valHealth", "valImpact"].forEach((id) => {
      if (el(id)) el(id).value = "";
    });
    sortState = { key: "healthScore", dir: "desc" };
    renderCatalog();
  });

  document.querySelectorAll('#columnToggles input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      const key = cb.dataset.col;
      const set = new Set(columnPrefs.cols);
      if (cb.checked) set.add(key);
      else set.delete(key);
      columnPrefs.cols = Array.from(set);
      saveColumnPrefs();
      renderCatalog();
    });
  });

  el("toggleQuantitiesGroupBtn")?.addEventListener("click", () => {
    columnPrefs.showQuantitiesGroup = !columnPrefs.showQuantitiesGroup;
    saveColumnPrefs();
    renderCatalog();
  });

  el("toggleNutrientsGroup")?.addEventListener("change", (e) => {
    columnPrefs.showNutrientsGroup = e.target.checked;
    saveColumnPrefs();
    renderCatalog();
  });

  el("toggleEnergyGroup")?.addEventListener("change", (e) => {
    columnPrefs.showEnergyGroup = e.target.checked;
    saveColumnPrefs();
    renderCatalog();
  });

  el("topScrollBar")?.addEventListener("scroll", () => {
    if (syncingTopScroll) return;
    const wrap = el("foodList")?.querySelector(".table-wrap");
    if (!wrap) return;
    syncingTableScroll = true;
    wrap.scrollLeft = el("topScrollBar").scrollLeft;
    syncingTableScroll = false;
  });

  window.addEventListener("resize", syncTopScrollbar);

  el("foodList").addEventListener("click", (e) => {
    const saveBtn = e.target.closest(".save-row-btn");
    if (saveBtn) {
      e.stopPropagation();
      const rowNum = Number(saveBtn.dataset.row);
      if (rowNum) saveRowEdits(rowNum);
      return;
    }

    const cancelBtn = e.target.closest(".cancel-edit-btn");
    if (cancelBtn) {
      e.stopPropagation();
      editingRowNumber = null;
      renderCatalog();
      return;
    }

    const editBtn = e.target.closest(".edit-row-btn");
    if (editBtn) {
      e.stopPropagation();
      editingRowNumber = Number(editBtn.dataset.row);
      renderCatalog();
      return;
    }

    if (e.target.closest("input, select, button")) {
      return;
    }

    const th = e.target.closest("th.sortable-col");
    if (th) {
      const key = th.dataset.sortKey;
      if (!key) return;
      if (sortState.key === key) {
        sortState.dir = sortState.dir === "asc" ? "desc" : "asc";
      } else {
        sortState.key = key;
        sortState.dir = key === "name" || key === "qtyLabel" ? "asc" : "desc";
      }
      renderCatalog();
      return;
    }

    const row = e.target.closest("tr.clickable-row");
    if (!row) return;
    const name = row.dataset.foodName;
    const food = foods.find((item) => item.name === name);
    if (food) renderDetailPanel(food);
  });

  el("closeDetailBtn")?.addEventListener("click", closeDetailPanel);

  el("savePhotoUrlBtn")?.addEventListener("click", () => {
    if (!selectedFoodName) return;
    const url = el("detailPhotoUrlInput").value.trim();
    if (!url) {
      setText("detailPhotoStatus", "Enter a photo URL or Google Drive link first.");
      return;
    }
    const existing = getManualPhotosForFood(selectedFoodName);
    setManualPhotosForFood(selectedFoodName, [...existing, url]);
    const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
    if (food) renderDetailPanel(food);
  });

  el("detailPhotoFileInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedFoodName) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const existing = getManualPhotosForFood(selectedFoodName);
        setManualPhotosForFood(selectedFoodName, [...existing, reader.result]);
        const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
        if (food) renderDetailPanel(food);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });

  el("removePhotoBtn")?.addEventListener("click", () => {
    if (!selectedFoodName) return;
    const existing = getManualPhotosForFood(selectedFoodName);
    if (!existing.length) {
      setText("detailPhotoStatus", "No saved photo to remove.");
      return;
    }
    const filtered = existing.filter((_, idx) => idx !== activeGalleryIndex);
    setManualPhotosForFood(selectedFoodName, filtered);
    activeGalleryIndex = 0;
    const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
    if (food) renderDetailPanel(food);
  });

  el("removeAllPhotosBtn")?.addEventListener("click", () => {
    if (!selectedFoodName) return;
    setManualPhotosForFood(selectedFoodName, []);
    activeGalleryIndex = 0;
    const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
    if (food) renderDetailPanel(food);
  });

  el("closeLightboxBtn")?.addEventListener("click", closePhotoLightbox);
  el("photoLightboxModal")?.addEventListener("click", (e) => {
    if (e.target === el("photoLightboxModal")) closePhotoLightbox();
  });
  el("lightboxPrevBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!activeGalleryPhotos.length) return;
    activeGalleryIndex = (activeGalleryIndex - 1 + activeGalleryPhotos.length) % activeGalleryPhotos.length;
    syncLightboxViewer();
    const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
    if (food) renderGalleryViewer(activeGalleryPhotos, food.name);
  });
  el("lightboxNextBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!activeGalleryPhotos.length) return;
    activeGalleryIndex = (activeGalleryIndex + 1) % activeGalleryPhotos.length;
    syncLightboxViewer();
    const food = foods.find((f) => normalizeFoodKey(f.name) === normalizeFoodKey(selectedFoodName));
    if (food) renderGalleryViewer(activeGalleryPhotos, food.name);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePhotoLightbox();
  });

  ["fNutri", "fYuka", "fOff", "fEpi"].forEach((id) => {
    el(id).addEventListener("input", updatePreviewScore);
    el(id).addEventListener("change", updatePreviewScore);
  });

  el("gSalt")?.addEventListener("input", updateSaltToSodiumHint);
  el("gSalt")?.addEventListener("change", updateSaltToSodiumHint);

  el("addFoodForm").addEventListener("submit", handleAddFood);
  el("scanBarcodeBtn").addEventListener("click", () => startScanner().catch((err) => {
    setText("offStatus", err.message);
  }));
  el("stopScanBtn").addEventListener("click", stopScanner);
}

window.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initSettings();
  initEventListeners();
  syncColumnControls();
  updateSaltToSodiumHint();
  updatePreviewScore();
  renderDashboard();
  renderCatalog();
  setupGoogleAuth();
  if (config.clientId) {
    ensureAuth(false).then(fetchSheetData).catch(() => {});
  }
});
