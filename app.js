const SCOPES = "https://www.googleapis.com/auth/spreadsheets";
const NUTRI_MAP = { A: 100, B: 75, C: 50, D: 25, E: 0 };
const NUTRI_RANK = { A: 5, B: 4, C: 3, D: 2, E: 1 };

const CORE_COLUMNS = [
  { key: "nutri", label: "Nutri" },
  { key: "yuka", label: "Yuka" },
  { key: "off", label: "OFF" },
  { key: "epi", label: "Epi Score" },
  { key: "healthScore", label: "Health Score" }
];

const QUANTITY_COLUMNS = [
  { key: "qtyLabel", label: "Quantity" },
  { key: "grams", label: "Qty (g)" },
  { key: "freq", label: "Freq / wk" },
  { key: "weeklyGrams", label: "Weekly Qty (g)" }
];

const IMPACT_COLUMNS = [
  { key: "impact", label: "Dietary Impact" }
];

const NUTRIENT_COLUMNS = [
  { key: "fiber", label: "Fiber (g / 100g)" },
  { key: "protein", label: "Protein (g / 100g)" },
  { key: "potassium", label: "Potassium (mg / 100g)" },
  { key: "magnesium", label: "Magnesium (mg / 100g)" },
  { key: "calcium", label: "Calcium (mg / 100g)" },
  { key: "iron", label: "Iron (mg / 100g)" },
  { key: "vitC", label: "Vitamin C (mg / 100g)" },
  { key: "vitA", label: "Vitamin A (mcg / 100g)" },
  { key: "vitB12", label: "Vitamin B12 (mcg / 100g)" }
];

const ENERGY_COLUMNS = [
  { key: "calories", label: "Calories (kcal / 100g)" },
  { key: "totalFat", label: "Total Fat (g / 100g)" },
  { key: "satFat", label: "Saturated Fat (g / 100g)" },
  { key: "carbs", label: "Carbohydrates (g / 100g)" },
  { key: "sugars", label: "Sugars (g / 100g)" },
  { key: "sodium", label: "Sodium (mg / 100g)" }
];

const ALL_COLUMN_DEFS = [
  ...CORE_COLUMNS,
  ...QUANTITY_COLUMNS,
  ...IMPACT_COLUMNS,
  ...NUTRIENT_COLUMNS,
  ...ENERGY_COLUMNS
];

const DEFAULT_VISIBLE_KEYS = [
  "nutri",
  "yuka",
  "off",
  "epi",
  "healthScore",
  "impact"
];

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

const WEEKLY_GUARDRAIL_LIMITS = [
  { key: "calories", limit: 14000 },
  { key: "totalFat", limit: 490 },
  { key: "satFat", limit: 154 },
  { key: "carbs", limit: 1820 },
  { key: "sugars", limit: 630 },
  { key: "sodium", limit: 14000 }
];

const COLS_STORAGE_KEY = "fht_visible_columns";
const TOP_METRIC_STORAGE_KEY = "fht_top_metric";
const PHOTOS_STORAGE_KEY = "fht_product_photos";
const SERVING_GRAMS_PER_DAY_DIVISOR = 7 * 236.109032; // Aligns 9420.75 g/wk -> ~5.7 servings/day

let tokenClient = null;
let accessToken = null;
let foods = [];
let lookupByName = {};
let headerMap = {};
let selectedFoodName = null;
let detailPhotoIndex = 0;
let currentDetailPhotos = [];
let activeDashboardPanel = null; // "coverage" | "guardrail" | null
let topMetric = localStorage.getItem(TOP_METRIC_STORAGE_KEY) || "impact";
let topSortDir = "desc"; // "desc" | "asc"
let currentSortField = "healthScore";
let productPhotos = loadProductPhotos();
const driveGalleryCache = {};
let html5QrCode = null;

// --- Helpers ---
function normKey(val) {
  return String(val ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function slugifyFoodName(val) {
  return normKey(val)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseNum(val) {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/,/g, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatMetricVal(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, "");
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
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
  try {
    localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(productPhotos));
  } catch (_) {}
}

function normalizePhotoUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }
  return trimmed;
}

// --- Settings, Top Metric & Column Visibility Persistence ---
const getSettings = () => ({
  clientId: localStorage.getItem("fht_client_id") || "",
  sheetId: localStorage.getItem("fht_sheet_id") || "1X6ZyKBCrsx6eM8zWT15s_CDtFV4zZMlzCXpUoSsB54c",
  sheetName: localStorage.getItem("fht_sheet_name") || "Overall",
  driveFolder: localStorage.getItem("fht_drive_folder") || ""
});

function expandColumnToken(token) {
  if (token === "quantities" || token === "quantityGroup" || token === "quantity") {
    return QUANTITY_COLUMNS.map((c) => c.key);
  }
  if (token === "nutrients" || token === "nutrientGroup") {
    return NUTRIENT_COLUMNS.map((c) => c.key);
  }
  if (token === "energy" || token === "energyGroup" || token === "guardrails") {
    return ENERGY_COLUMNS.map((c) => c.key);
  }
  return [token];
}

function getVisibleColumns() {
  try {
    const saved = JSON.parse(localStorage.getItem(COLS_STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) {
      const expanded = [];
      for (const item of saved) {
        for (const k of expandColumnToken(item)) {
          if (ALL_COLUMN_DEFS.some((def) => def.key === k) && !expanded.includes(k)) {
            expanded.push(k);
          }
        }
      }
      if (expanded.length > 0) return expanded;
    }
  } catch (_) {}
  return [...DEFAULT_VISIBLE_KEYS];
}

function saveVisibleColumns(cols) {
  const unique = [];
  for (const k of cols) {
    if (ALL_COLUMN_DEFS.some((def) => def.key === k) && !unique.includes(k)) {
      unique.push(k);
    }
  }
  localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(unique.length > 0 ? unique : DEFAULT_VISIBLE_KEYS));
}

function syncColumnControls() {
  const visible = getVisibleColumns();
  const visibleSet = new Set(visible);

  document.querySelectorAll('#columnToggles input[type="checkbox"], #toggleNutrientsGroup, #toggleEnergyGroup, [data-col-checkbox]').forEach((cb) => {
    const token = cb.dataset.col || (cb.id === "toggleNutrientsGroup" ? "nutrients" : cb.id === "toggleEnergyGroup" ? "energy" : "");
    if (!token) return;
    const keys = expandColumnToken(token);
    cb.checked = keys.length > 0 && keys.every((k) => visibleSet.has(k));
  });

  document.querySelectorAll('#toggleQuantitiesGroupBtn, button[data-col], .col-toggle-btn[data-col]').forEach((btn) => {
    const token = btn.dataset.col || (btn.id === "toggleQuantitiesGroupBtn" ? "quantities" : "");
    if (!token) return;
    const keys = expandColumnToken(token);
    const active = keys.length > 0 && keys.every((k) => visibleSet.has(k));
    btn.classList.toggle("active", active);
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function setGroupChecked(token, shouldShow) {
  const keys = expandColumnToken(token);
  if (!keys.length) return false;
  const current = getVisibleColumns();
  let next;

  if (shouldShow) {
    next = [...current];
    for (const k of keys) {
      if (!next.includes(k)) next.push(k);
    }
  } else {
    const removeSet = new Set(keys);
    next = current.filter((k) => !removeSet.has(k));
    if (next.length === 0) return false;
  }

  saveVisibleColumns(next);
  syncColumnControls();
  renderCatalog();
  return true;
}

function toggleColumnToken(token) {
  const keys = expandColumnToken(token);
  const current = getVisibleColumns();
  const currentSet = new Set(current);
  const allPresent = keys.length > 0 && keys.every((k) => currentSet.has(k));
  return setGroupChecked(token, !allPresent);
}

function syncTopMetricUI() {
  const sel = document.getElementById("topMetricSelect");
  if (sel) {
    sel.value = topMetric === "healthScore" ? "healthScore" : "impact";
  }
}

function syncTopSortBtnUI() {
  const btn = document.getElementById("topSortDirBtn");
  if (!btn) return;
  const isAsc = topSortDir === "asc";
  btn.dataset.dir = isAsc ? "asc" : "desc";
  btn.textContent = isAsc ? "↑ Asc" : "↓ Desc";
}

function setSortDirection(dir) {
  const normalized = dir === "asc" ? "asc" : "desc";
  const btn = document.getElementById("sortDirBtn");
  if (btn) {
    btn.dataset.dir = normalized;
    btn.textContent = normalized === "desc" ? "↓ Desc" : "↑ Asc";
  }
  return normalized;
}

function getSortDirection() {
  const btn = document.getElementById("sortDirBtn");
  return btn?.dataset.dir === "asc" ? "asc" : "desc";
}

function getFieldLabel(field) {
  if (field === "name") return "Product";
  const def = ALL_COLUMN_DEFS.find((c) => c.key === field);
  return def ? def.label : field;
}

function updateSortSummary(field, dir) {
  const arrow = dir === "desc" ? "↓" : "↑";
  setHtml("sortSummaryBadge", `<strong>${escapeHtml(getFieldLabel(field))} ${arrow}</strong>`);
}

document.getElementById("topMetricSelect")?.addEventListener("change", (e) => {
  topMetric = e.currentTarget.value === "healthScore" ? "healthScore" : "impact";
  localStorage.setItem(TOP_METRIC_STORAGE_KEY, topMetric);
  renderApp();
});

document.getElementById("topSortDirBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  topSortDir = topSortDir === "asc" ? "desc" : "asc";
  syncTopSortBtnUI();
  renderApp();
});

function loadSettingsUI() {
  const s = getSettings();
  const clientEl = document.getElementById("clientIdInput");
  const sheetIdEl = document.getElementById("sheetIdInput");
  const sheetNameEl = document.getElementById("sheetNameInput");
  const driveFolderEl = document.getElementById("driveFolderInput");
  if (clientEl) clientEl.value = s.clientId;
  if (sheetIdEl) sheetIdEl.value = s.sheetId;
  if (sheetNameEl) sheetNameEl.value = s.sheetName;
  if (driveFolderEl) driveFolderEl.value = s.driveFolder;
  if (!s.clientId) {
    document.getElementById("settingsPanel")?.classList.remove("hidden");
  }
}

document.getElementById("settingsToggleBtn")?.addEventListener("click", () => {
  document.getElementById("settingsPanel")?.classList.toggle("hidden");
});

document.getElementById("saveSettingsBtn")?.addEventListener("click", () => {
  localStorage.setItem("fht_client_id", (document.getElementById("clientIdInput")?.value || "").trim());
  localStorage.setItem("fht_sheet_id", (document.getElementById("sheetIdInput")?.value || "").trim());
  localStorage.setItem("fht_sheet_name", (document.getElementById("sheetNameInput")?.value || "").trim() || "Overall");
  localStorage.setItem("fht_drive_folder", (document.getElementById("driveFolderInput")?.value || "").trim());
  document.getElementById("settingsPanel")?.classList.add("hidden");

  if (accessToken) {
    fetchSheetData();
  } else {
    initGoogleAuth();
    requestToken();
  }
});

// --- Google OAuth ---
function initGoogleAuth() {
  const { clientId } = getSettings();
  if (!clientId || !window.google?.accounts?.oauth2) return;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) {
        setStatus("Auth error: " + resp.error);
        return;
      }
      accessToken = resp.access_token;
      const authBtn = document.getElementById("authBtn");
      if (authBtn) authBtn.textContent = "Connected ✓";
      setStatus("Synced with Google Sheets");
      fetchSheetData();
    }
  });
}

function requestToken(prompt = "") {
  const { clientId } = getSettings();
  if (!clientId) {
    document.getElementById("settingsPanel")?.classList.remove("hidden");
    alert("Please enter your Google OAuth Client ID first.");
    return;
  }
  if (!tokenClient) initGoogleAuth();
  tokenClient?.requestAccessToken({ prompt });
}

document.getElementById("authBtn")?.addEventListener("click", () => requestToken(""));
document.getElementById("refreshBtn")?.addEventListener("click", fetchSheetData);

function setStatus(msg) {
  setText("syncStatus", msg);
}

// --- Scoring & Weekly Quantity Normalization ---
function computeHealthScore(nutriGrade, yuka, off, epi) {
  const nutriNum = NUTRI_MAP[(nutriGrade || "C").toUpperCase()] ?? 50;
  return (nutriNum + Number(yuka || 0) + Number(off || 0) + Number(epi || 50)) / 4;
}

function resolveWeeklyGramsFromRow(row, map, grams, freq) {
  if (map.weeklyQty >= 0 && row[map.weeklyQty] !== undefined && row[map.weeklyQty] !== "") {
    const parsedWeekly = parseNum(row[map.weeklyQty]);
    if (parsedWeekly !== null && parsedWeekly >= 0) {
      return parsedWeekly;
    }
  }
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  const f = Number.isFinite(freq) && freq > 0 ? freq : 0;
  return g * f;
}

function getEffectiveWeeklyGrams(food) {
  const direct = parseNum(food?.weeklyGrams);
  if (direct !== null && direct >= 0) return direct;
  const g = parseNum(food?.grams) ?? 0;
  const f = parseNum(food?.freq) ?? 0;
  return g * f;
}

function parseLookupSheet(values) {
  const map = {};
  if (!Array.isArray(values) || values.length < 2) return map;

  const headers = values[0].map((h) => normKey(h));
  const nameIdx = Math.max(0, headers.findIndex((h) => h.includes("product") || h === "food" || h === "name"));

  const colMatchers = {
    fiber: (h) => h.includes("fiber"),
    protein: (h) => h.includes("protein"),
    potassium: (h) => h.includes("potassium"),
    magnesium: (h) => h.includes("magnesium"),
    calcium: (h) => h.includes("calcium"),
    iron: (h) => h.includes("iron"),
    vitC: (h) => h.includes("vitamin c") || h === "vit c",
    vitA: (h) => h.includes("vitamin a") || h === "vit a",
    vitB12: (h) => h.includes("vitamin b12") || h === "vit b12" || h.includes("b12"),
    calories: (h) => h.includes("calorie") || h.includes("kcal"),
    totalFat: (h) => h.includes("total fat"),
    satFat: (h) => h.includes("saturated fat") || h.includes("sat fat"),
    carbs: (h) => h.includes("carbohydrate") || h.includes("carbs"),
    sugars: (h) => h.includes("sugar"),
    sodium: (h) => h.includes("sodium")
  };

  const idxByKey = {};
  Object.entries(colMatchers).forEach(([key, fn]) => {
    idxByKey[key] = headers.findIndex(fn);
  });

  for (const row of values.slice(1)) {
    const rawName = row[nameIdx];
    const k = normKey(rawName);
    if (!k) continue;
    const entry = {};
    Object.entries(idxByKey).forEach(([key, idx]) => {
      if (idx >= 0) {
        const n = parseNum(row[idx]);
        if (n !== null) entry[key] = n;
      }
    });
    map[k] = entry;
  }
  return map;
}

// --- Google Sheets Read / Write ---
async function fetchSheetData() {
  if (!accessToken) return;
  const { sheetId, sheetName } = getSettings();
  setStatus("Loading sheet...");

  const mainUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}!A1:K200`;
  const lookupUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Lookup")}!A1:P200`;

  const [mainRes, lookupRes] = await Promise.all([
    fetch(mainUrl, { headers: { Authorization: `Bearer ${accessToken}` } }),
    fetch(lookupUrl, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null)
  ]);

  const data = await mainRes.json();
  if (data.error) {
    if (mainRes.status === 401) {
      accessToken = null;
      const authBtn = document.getElementById("authBtn");
      if (authBtn) authBtn.textContent = "Sign in with Google";
      setStatus("Session expired — click Sign in with Google");
    } else {
      setStatus("Sheet error: " + data.error.message);
    }
    return;
  }

  if (lookupRes && lookupRes.ok) {
    const lookupJson = await lookupRes.json();
    if (Array.isArray(lookupJson.values)) {
      lookupByName = parseLookupSheet(lookupJson.values);
    }
  }

  if (!data.values || data.values.length < 2) {
    setStatus("No rows found in " + sheetName);
    return;
  }

  const headers = data.values[0].map((h) => normKey(h));
  headerMap = {
    name: headers.findIndex((h) => h === "product name" || h.includes("product") || h === "food"),
    qtyLabel: headers.findIndex((h) => h === "quantity"),
    grams: headers.findIndex((h) => h.includes("quantity (grams)") || h.includes("grams")),
    freq: headers.findIndex((h) => h.includes("frequency") || h.includes("freq")),
    weeklyQty: headers.findIndex((h) => h === "weekly quantity" || h.includes("weekly quantity")),
    nutri: headers.findIndex((h) => h === "nutri" || h.includes("nutri")),
    yuka: headers.findIndex((h) => h === "yuka" || h.includes("yuka")),
    off: headers.findIndex((h) => h === "off" || h.includes("off")),
    epi: headers.findIndex((h) => h.includes("epi")),
    score: headers.findIndex((h) => h === "health score"),
    impact: headers.findIndex((h) => h.includes("impact"))
  };

  const nameCol = headerMap.name >= 0 ? headerMap.name : 0;

  foods = data.values
    .slice(1)
    .filter((row) => {
      const val = String(row?.[nameCol] ?? "").trim();
      return val && !["weekly total", "weekly target", "coverage ratio", "capped coverage ratio", "nutrient completeness", "guardrail score", "overall health score", "food quality score", "servings / day"].includes(normKey(val));
    })
    .map((row, idx) => {
      const name = String(row[nameCol] || "").trim();
      const qtyLabel = headerMap.qtyLabel >= 0 ? String(row[headerMap.qtyLabel] || "") : "";
      const nutri = String(row[headerMap.nutri] || "C").trim().toUpperCase();
      const yuka = parseNum(row[headerMap.yuka]) ?? 0;
      const off = parseNum(row[headerMap.off]) ?? 0;
      const epi = headerMap.epi >= 0 && row[headerMap.epi] !== "" ? (parseNum(row[headerMap.epi]) ?? 50) : 50;
      const sheetScore = headerMap.score >= 0 ? parseNum(row[headerMap.score]) : null;
      const healthScore = sheetScore !== null ? sheetScore : computeHealthScore(nutri, yuka, off, epi);
      const grams = headerMap.grams >= 0 ? (parseNum(row[headerMap.grams]) ?? 0) : 0;
      const freq = headerMap.freq >= 0 ? (parseNum(row[headerMap.freq]) ?? 0) : 0;
      const weeklyGrams = resolveWeeklyGramsFromRow(row, headerMap, grams, freq);
      const sheetImpact = headerMap.impact >= 0 ? parseNum(row[headerMap.impact]) : null;
      const impact = sheetImpact !== null ? sheetImpact : ((healthScore - 50) * (weeklyGrams / 100));

      return {
        rowNumber: idx + 2,
        name,
        qtyLabel,
        nutri,
        yuka,
        off,
        epi,
        healthScore,
        grams,
        freq,
        weeklyGrams,
        impact
      };
    });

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
  row[1] = item.qtyLabel || `${item.grams}g`;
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

  if (res.ok) {
    await fetchSheetData();
    switchTab("catalog");
  } else {
    const err = await res.json();
    alert("Failed to write to sheet: " + (err.error?.message || "Unknown error"));
  }
}

// --- Nutrient, Energy & Dashboard Indicators Computation ---
function computeBreakdowns(foodList, lookupMap) {
  const weeklyTotals = {};
  for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
    weeklyTotals[col.key] = 0;
  }

  let totalWeeklyGrams = 0;
  let weightedHealthSum = 0;

  for (const f of foodList || []) {
    const wGrams = getEffectiveWeeklyGrams(f);
    if (wGrams <= 0) continue;

    totalWeeklyGrams += wGrams;
    const hScore = Number(f.healthScore);
    if (Number.isFinite(hScore)) {
      weightedHealthSum += hScore * wGrams;
    }

    const lookup = lookupMap?.[normKey(f.name)];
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
    const ratio = target > 0 ? (total / target) * 100 : 0;
    const cappedRatio = Math.min(1, target > 0 ? total / target : 0);
    return {
      key,
      label: nutrientLabels[key] || key,
      total,
      target,
      ratio,
      cappedRatio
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
    const adherence = total <= 0 ? 100 : 100 * Math.min(1, limit / total);
    return {
      key,
      label: guardrailLabels[key] || key,
      total,
      limit,
      adherence
    };
  });

  const foodQualityScore = totalWeeklyGrams > 0 ? weightedHealthSum / totalWeeklyGrams : null;

  const positiveCapped = coverageItems
    .map((c) => Math.max(1e-6, c.cappedRatio))
    .filter((v) => Number.isFinite(v));
  const geoMean = positiveCapped.length > 0
    ? Math.exp(positiveCapped.reduce((acc, v) => acc + Math.log(v), 0) / positiveCapped.length)
    : 0;
  const nutrientCompleteness = geoMean * 100;

  const guardrailScore = guardrailItems.length > 0
    ? guardrailItems.reduce((acc, g) => acc + g.adherence, 0) / guardrailItems.length
    : null;

  const servingsPerDay = totalWeeklyGrams > 0
    ? totalWeeklyGrams / SERVING_GRAMS_PER_DAY_DIVISOR
    : 0;

  const overallHealthScore =
    foodQualityScore !== null && guardrailScore !== null
      ? 0.25 * foodQualityScore + 0.40 * nutrientCompleteness + 0.35 * guardrailScore
      : null;

  return {
    totalWeeklyGrams,
    weeklyTotals,
    coverageItems,
    guardrailItems,
    servingsPerDay,
    foodQualityScore,
    nutrientCompleteness,
    guardrailScore,
    overallHealthScore
  };
}

function computeDashboardIndicators(foodList, lookupMap) {
  return computeBreakdowns(foodList, lookupMap);
}

// --- KPI Tier Coloring & Breakdown Panels ---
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

function getBandColorClass(rawValue) {
  const v = Number(rawValue);
  if (!Number.isFinite(v)) return "";
  if (v < 50) return "band-purple";
  if (v < 75) return "band-red";
  if (v < 100) return "band-orange";
  if (v <= 110) return "band-blue";
  return "band-green";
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

function renderBreakdownPanels() {
  const covPanel = document.getElementById("coverageRatioPanel");
  const grPanel = document.getElementById("guardrailAdherencePanel");
  const covCard = document.getElementById("nutrientKpiCard");
  const grCard = document.getElementById("guardrailKpiCard");

  if (!covPanel || !grPanel) return;

  covPanel.classList.toggle("hidden", activeDashboardPanel !== "coverage");
  grPanel.classList.toggle("hidden", activeDashboardPanel !== "guardrail");

  if (covCard) {
    covCard.classList.toggle("is-active", activeDashboardPanel === "coverage");
    covCard.setAttribute("aria-expanded", String(activeDashboardPanel === "coverage"));
  }
  if (grCard) {
    grCard.classList.toggle("is-active", activeDashboardPanel === "guardrail");
    grCard.setAttribute("aria-expanded", String(activeDashboardPanel === "guardrail"));
  }

  if (!activeDashboardPanel) return;

  const { coverageItems, guardrailItems } = computeBreakdowns(foods, lookupByName);

  const covListEl = document.getElementById("coverageRatioList");
  if (covListEl && activeDashboardPanel === "coverage") {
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
  if (grListEl && activeDashboardPanel === "guardrail") {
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
  activeDashboardPanel = activeDashboardPanel === panelKey ? null : panelKey;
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
    activeDashboardPanel = null;
    renderBreakdownPanels();
  });
});

// --- Sorting & Filtering ---
function matchesNumericFilter(value, opId, valId) {
  const op = document.getElementById(opId)?.value;
  const rawVal = document.getElementById(valId)?.value;
  if (!op || op === "any" || rawVal === "") return true;
  const threshold = parseFloat(rawVal);
  if (isNaN(threshold)) return true;

  if (op === "gt") return value > threshold;
  if (op === "gte") return value >= threshold;
  if (op === "lt") return value < threshold;
  if (op === "lte") return value <= threshold;
  return true;
}

function getSortValue(food, field) {
  if (!food) return 0;
  if (field === "name") return String(food.name || "").toLowerCase();
  if (field === "qtyLabel") return String(food.qtyLabel || "").toLowerCase();
  if (field === "nutri") return NUTRI_RANK[food.nutri] || 0;
  if (field === "weeklyGrams") return getEffectiveWeeklyGrams(food);
  if (field in food) return Number(food[field]) || 0;
  const lookup = lookupByName?.[normKey(food.name)];
  return Number(lookup?.[field]) || 0;
}

function compareFoods(a, b, field, dir) {
  const valA = getSortValue(a, field);
  const valB = getSortValue(b, field);

  let diff = 0;
  if (typeof valA === "string" && typeof valB === "string") {
    diff = valA.localeCompare(valB);
  } else {
    diff = (Number(valA) || 0) - (Number(valB) || 0);
  }

  if (diff === 0) {
    return String(a.name || "").localeCompare(String(b.name || ""));
  }
  return dir === "asc" ? diff : -diff;
}

// --- Rendering & Score Tier Colors ---
function scoreBadgeClass(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return "badge-low";
  if (n >= 85) return "badge-green";
  if (n >= 70) return "badge-high";
  if (n >= 45) return "badge-mid";
  return "badge-low";
}

function renderColumnCell(food, colKey) {
  if (colKey === "nutri") return `<td><strong>${escapeHtml(food.nutri)}</strong></td>`;
  if (colKey === "yuka") return `<td>${escapeHtml(String(food.yuka))}</td>`;
  if (colKey === "off") return `<td>${escapeHtml(String(food.off))}</td>`;
  if (colKey === "epi") return `<td>${escapeHtml(String(food.epi))}</td>`;
  if (colKey === "healthScore") {
    const val = Number(food.healthScore);
    return `<td><span class="badge ${scoreBadgeClass(val)}">${val.toFixed(1)}</span></td>`;
  }
  if (colKey === "qtyLabel") {
    return `<td>${escapeHtml(food.qtyLabel || "—")}</td>`;
  }
  if (colKey === "grams") {
    return `<td>${escapeHtml(formatMetricVal(food.grams ?? 0))}</td>`;
  }
  if (colKey === "freq") {
    return `<td>${escapeHtml(formatMetricVal(food.freq ?? 0))}</td>`;
  }
  if (colKey === "weeklyGrams") {
    return `<td>${escapeHtml(formatMetricVal(getEffectiveWeeklyGrams(food)))}</td>`;
  }
  if (colKey === "impact") {
    return `<td>${Number(food.impact).toFixed(1)}</td>`;
  }

  const lookup = lookupByName?.[normKey(food.name)];
  if (lookup && lookup[colKey] !== undefined && lookup[colKey] !== null) {
    return `<td>${escapeHtml(formatMetricVal(lookup[colKey]))}</td>`;
  }
  return `<td>—</td>`;
}

function getDetailMetricTone(key, kind, rawValue) {
  const val = Number(rawValue);
  if (!Number.isFinite(val) || val <= 0) return "";

  if (kind === "nutrient") {
    const entry = WEEKLY_NUTRIENT_TARGETS.find((item) => item.key === key);
    if (!entry || !entry.target) return "";
    return val >= entry.target * 0.15 ? "detail-row-good" : "";
  }

  if (kind === "guardrail") {
    const entry = WEEKLY_GUARDRAIL_LIMITS.find((item) => item.key === key);
    if (!entry || !entry.limit) return "";
    if (val >= entry.limit * 0.15) return "detail-row-bad";
    if (val >= entry.limit * 0.08) return "detail-row-warn";
    return "";
  }

  return "";
}

// --- Google Drive Photos & Product Detail Panel ---
async function fetchDrivePhotosForFood(productName) {
  const key = normKey(productName);
  if (!key || !accessToken) return [];
  if (driveGalleryCache[key]) return driveGalleryCache[key];

  const slug = slugifyFoodName(productName);
  const terms = [productName, slug].filter(Boolean);
  const qParts = terms.map((t) => `name contains '${String(t).replace(/'/g, "\\'")}' and mimeType contains 'image/' and trashed = false`);
  const q = encodeURIComponent(`(${qParts.join(" or ")})`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,thumbnailLink)&pageSize=20`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) return [];
  const data = await res.json();
  const items = Array.isArray(data.files)
    ? data.files.map((f) => ({
      id: f.id,
      name: f.name || productName,
      url: `https://lh3.googleusercontent.com/d/${f.id}`
    }))
    : [];

  driveGalleryCache[key] = items;
  return items;
}

async function uploadPhotoToGoogleDrive(file, productName) {
  if (!accessToken) {
    requestToken("consent");
    throw new Error("Sign in with Google to upload photos to Drive.");
  }

  const { driveFolder } = getSettings();
  const safeSlug = slugifyFoodName(productName) || "food";
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const metadata = { name: `${safeSlug}-${Date.now()}.${ext}` };
  if (driveFolder && /^[a-zA-Z0-9_-]{10,}$/.test(driveFolder.trim()) && !driveFolder.includes("/")) {
    metadata.parents = [driveFolder.trim()];
  }

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", file);

  const uploadRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(uploadData.error?.message || "Drive upload failed.");
  }

  await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploadData.id)}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ role: "reader", type: "anyone" })
  }).catch(() => {});

  delete driveGalleryCache[normKey(productName)];
  return `https://lh3.googleusercontent.com/d/${uploadData.id}`;
}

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
  document.getElementById("productDetailPanel")?.classList.add("hidden");
  document.getElementById("catalogLayout")?.classList.remove("has-detail");
  renderCatalog();
}

document.getElementById("closeDetailBtn")?.addEventListener("click", closeProductDetail);

async function renderDetailPanel() {
  const panel = document.getElementById("productDetailPanel");
  const layout = document.getElementById("catalogLayout");
  if (!panel) return;

  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) {
    panel.classList.add("hidden");
    layout?.classList.remove("has-detail");
    return;
  }

  panel.classList.remove("hidden");
  layout?.classList.add("has-detail");

  setText("detailProductName", food.name);
  setText("detailSubMeta", `Qty: ${food.qtyLabel || "—"} • Portion: ${formatMetricVal(food.grams)}g • Freq: ${formatMetricVal(food.freq)}/wk • Weekly: ${formatMetricVal(getEffectiveWeeklyGrams(food))}g/wk`);

  const manualUrl = productPhotos[normKey(food.name)] || "";
  const urlInputEl = document.getElementById("detailPhotoUrlInput");
  if (urlInputEl) urlInputEl.value = manualUrl;

  const photos = [];
  if (manualUrl) {
    photos.push({ name: "Saved photo", url: manualUrl });
  }
  if (accessToken) {
    try {
      const drivePhotos = await fetchDrivePhotosForFood(food.name);
      for (const dp of drivePhotos) {
        if (!photos.some((p) => p.url === dp.url)) {
          photos.push(dp);
        }
      }
    } catch (_) {}
  }

  currentDetailPhotos = photos;
  const galleryEl = document.getElementById("detailPhotoGallery");
  const placeholderEl = document.getElementById("detailPhotoPlaceholder");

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
          <span class="detail-photo-caption">${escapeHtml(activePhoto.name)}</span>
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

  const lookup = lookupByName[normKey(food.name)] || {};
  const infoRows = [
    { label: "Quantity Label", val: food.qtyLabel || "—", rowClass: "" },
    { label: "Quantity (grams)", val: formatMetricVal(food.grams), rowClass: "" },
    { label: "Frequency (per week)", val: formatMetricVal(food.freq), rowClass: "" },
    { label: "Weekly Quantity (g)", val: formatMetricVal(getEffectiveWeeklyGrams(food)), rowClass: "" },
    { label: "Nutri-Score", val: food.nutri, rowClass: "" },
    { label: "Yuka Score", val: food.yuka, rowClass: "" },
    { label: "Open Food Facts", val: food.off, rowClass: "" },
    { label: "Epi Score", val: food.epi, rowClass: "" },
    { label: "Health Score", val: Number(food.healthScore).toFixed(1), rowClass: "" },
    { label: "Dietary Impact", val: Number(food.impact).toFixed(1), rowClass: "" },
    ...NUTRIENT_COLUMNS.map((c) => ({
      label: c.label,
      val: formatMetricVal(lookup[c.key]),
      rowClass: getDetailMetricTone(c.key, "nutrient", lookup[c.key])
    })),
    ...ENERGY_COLUMNS.map((c) => ({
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

// Photo URL / File / Remove handlers
document.getElementById("savePhotoUrlBtn")?.addEventListener("click", () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  const rawUrl = document.getElementById("detailPhotoUrlInput")?.value || "";
  const normalized = normalizePhotoUrl(rawUrl);
  const key = normKey(food.name);
  if (normalized) {
    productPhotos[key] = normalized;
  } else {
    delete productPhotos[key];
  }
  saveProductPhotos();
  setText("detailPhotoStatus", normalized ? "Photo saved." : "Photo cleared.");
  renderDetailPanel();
});

document.getElementById("detailPhotoFileInput")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!file || !food) return;

  setText("detailPhotoStatus", "Uploading photo...");
  try {
    let url = "";
    if (accessToken) {
      url = await uploadPhotoToGoogleDrive(file, food.name);
    } else {
      url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
    }
    productPhotos[normKey(food.name)] = url;
    saveProductPhotos();
    setText("detailPhotoStatus", "Photo attached.");
    renderDetailPanel();
  } catch (err) {
    setText("detailPhotoStatus", err.message || "Photo upload failed.");
  } finally {
    e.target.value = "";
  }
});

document.getElementById("removePhotoBtn")?.addEventListener("click", () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  delete productPhotos[normKey(food.name)];
  saveProductPhotos();
  setText("detailPhotoStatus", "Saved photo removed.");
  renderDetailPanel();
});

document.getElementById("removeAllPhotosBtn")?.addEventListener("click", () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  const key = normKey(food.name);
  delete productPhotos[key];
  delete driveGalleryCache[key];
  detailPhotoIndex = 0;
  saveProductPhotos();
  setText("detailPhotoStatus", "All local gallery photos cleared.");
  renderDetailPanel();
});

// --- Lightbox Pop-Up ---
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
  if (e.target.id === "photoLightboxModal") closePhotoLightbox();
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

// --- Top Horizontal Scrollbar Sync ---
function syncTopScrollBar() {
  const topBar = document.getElementById("topScrollBar");
  const topInner = document.getElementById("topScrollInner");
  const wrap = document.getElementById("foodList");
  if (!topBar || !topInner || !wrap) return;

  const scrollWidth = wrap.scrollWidth;
  const clientWidth = wrap.clientWidth;
  if (scrollWidth > clientWidth + 2) {
    topBar.classList.remove("hidden");
    topInner.style.width = `${scrollWidth}px`;
    topBar.scrollLeft = wrap.scrollLeft;
  } else {
    topBar.classList.add("hidden");
  }
}

document.getElementById("topScrollBar")?.addEventListener("scroll", (e) => {
  const wrap = document.getElementById("foodList");
  if (wrap && Math.abs(wrap.scrollLeft - e.currentTarget.scrollLeft) > 1) {
    wrap.scrollLeft = e.currentTarget.scrollLeft;
  }
});

document.getElementById("foodList")?.addEventListener("scroll", (e) => {
  const topBar = document.getElementById("topScrollBar");
  if (topBar && Math.abs(topBar.scrollLeft - e.currentTarget.scrollLeft) > 1) {
    topBar.scrollLeft = e.currentTarget.scrollLeft;
  }
});

window.addEventListener("resize", syncTopScrollBar);

// --- Dashboard & Catalog Rendering ---
function renderApp() {
  setText("foodCount", foods.length);
  syncTopMetricUI();
  syncTopSortBtnUI();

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

  const isHealthMode = topMetric === "healthScore";
  const dirMultiplier = topSortDir === "asc" ? 1 : -1;
  const top = [...foods]
    .sort((a, b) => {
      const valA = isHealthMode ? (Number(a.healthScore) || 0) : (Number(a.impact) || 0);
      const valB = isHealthMode ? (Number(b.healthScore) || 0) : (Number(b.impact) || 0);
      if (valA !== valB) return (valA - valB) * dirMultiplier;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 10);

  const topListEl = document.getElementById("topFoodsList");
  if (topListEl) {
    topListEl.innerHTML = top.map((f) => {
      const wGrams = getEffectiveWeeklyGrams(f);
      const metricVal = isHealthMode ? (Number(f.healthScore) || 0) : (Number(f.impact) || 0);
      const metricLabel = isHealthMode ? "Health Score" : "Dietary Impact";
      return `
        <div class="food-item">
          <div>
            <strong>${escapeHtml(f.name)}</strong>
            <div class="food-meta">Nutri ${f.nutri} • Yuka ${f.yuka} • OFF ${f.off} • Epi ${f.epi}${wGrams ? ` • ${formatMetricVal(wGrams)}g/wk` : ""}</div>
          </div>
          <span class="badge ${scoreBadgeClass(metricVal)}" title="${metricLabel}">${metricVal.toFixed(1)}</span>
        </div>
      `;
    }).join("");
  }

  renderCatalog();
  renderBreakdownPanels();
  if (selectedFoodName) {
    renderDetailPanel();
  }
}

function renderCatalog() {
  const q = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
  const nutriFilter = document.getElementById("filterNutri")?.value || "ALL";
  const visibleCols = getVisibleColumns();

  if (currentSortField !== "name" && !visibleCols.includes(currentSortField)) {
    currentSortField = visibleCols.includes("healthScore") ? "healthScore" : visibleCols[0];
  }

  const sortDir = setSortDirection(getSortDirection());
  updateSortSummary(currentSortField, sortDir);
  const arrow = sortDir === "desc" ? "↓" : "↑";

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
    .sort((a, b) => compareFoods(a, b, currentSortField, sortDir));

  setText("filteredCount", `Showing ${filtered.length} of ${foods.length} foods`);

  const listEl = document.getElementById("foodList");
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="hint" style="padding:12px;">No matching foods found.</p>`;
    syncTopScrollBar();
    return;
  }

  const nameActive = currentSortField === "name";
  const headerCells = visibleCols.map((key) => {
    const def = ALL_COLUMN_DEFS.find((c) => c.key === key);
    const label = def ? def.label : key;
    const isActive = currentSortField === key;
    return `
      <th data-sort-field="${escapeHtml(key)}" class="${isActive ? "sorted-col" : ""}" style="cursor:pointer;">
        ${escapeHtml(label)}${isActive ? ` ${arrow}` : ""}
      </th>
    `;
  }).join("");

  const bodyRows = filtered.map((f) => {
    const metricCells = visibleCols.map((key) => renderColumnCell(f, key)).join("");
    const isSelected = selectedFoodName === f.name;
    return `
      <tr data-food="${escapeHtml(f.name)}" class="${isSelected ? "selected-row" : ""}" style="cursor:pointer;">
        <td><button type="button" class="food-name-link" data-open-food="${escapeHtml(f.name)}">${escapeHtml(f.name)}</button></td>
        ${metricCells}
      </tr>
    `;
  }).join("");

  listEl.innerHTML = `
    <table class="food-table">
      <thead>
        <tr>
          <th data-sort-field="name" class="${nameActive ? "sorted-col" : ""}" style="cursor:pointer;">
            Product${nameActive ? ` ${arrow}` : ""}
          </th>
          ${headerCells}
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;

  listEl.querySelectorAll("thead th[data-sort-field]").forEach((th) => {
    th.addEventListener("click", (e) => {
      e.stopPropagation();
      const clickedField = th.dataset.sortField;
      if (!clickedField) return;
      if (currentSortField === clickedField) {
        setSortDirection(getSortDirection() === "desc" ? "asc" : "desc");
      } else {
        currentSortField = clickedField;
        setSortDirection(clickedField === "name" ? "asc" : "desc");
      }
      renderCatalog();
    });
  });

  listEl.querySelectorAll("[data-open-food]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openProductDetail(btn.dataset.openFood || "");
    });
  });

  listEl.querySelectorAll("tbody tr[data-food]").forEach((tr) => {
    tr.addEventListener("click", () => {
      openProductDetail(tr.dataset.food || "");
    });
  });

  requestAnimationFrame(syncTopScrollBar);
}

// Individual column checkboxes
document.querySelectorAll('#columnToggles input[type="checkbox"], [data-col-checkbox]').forEach((cb) => {
  cb.addEventListener("change", (e) => {
    const token = e.currentTarget.dataset.col;
    if (!token) return;
    const ok = setGroupChecked(token, e.currentTarget.checked);
    if (!ok) {
      e.currentTarget.checked = true;
    }
  });
});

// Nutrients & Energy group checkboxes
["toggleNutrientsGroup", "toggleEnergyGroup"].forEach((id) => {
  document.getElementById(id)?.addEventListener("change", (e) => {
    const token = e.currentTarget.dataset.col || (id === "toggleNutrientsGroup" ? "nutrients" : "energy");
    const ok = setGroupChecked(token, e.currentTarget.checked);
    if (!ok) {
      e.currentTarget.checked = true;
    }
  });
});

// Quantities & Freq toggle button
document.querySelectorAll('#toggleQuantitiesGroupBtn, button[data-col], .col-toggle-btn[data-col]').forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    const token = e.currentTarget.dataset.col || (e.currentTarget.id === "toggleQuantitiesGroupBtn" ? "quantities" : "");
    if (!token) return;
    toggleColumnToken(token);
  });
});

document.getElementById("sortDirBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  const currentDir = e.currentTarget.dataset.dir === "asc" ? "asc" : "desc";
  setSortDirection(currentDir === "desc" ? "asc" : "desc");
  renderCatalog();
});

document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
  const searchEl = document.getElementById("searchInput");
  const nutriEl = document.getElementById("filterNutri");

  if (searchEl) searchEl.value = "";
  if (nutriEl) nutriEl.value = "ALL";
  currentSortField = "healthScore";
  setSortDirection("desc");

  ["opYuka", "opOff", "opEpi", "opHealth", "opImpact"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "any";
  });
  ["valYuka", "valOff", "valEpi", "valHealth", "valImpact"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  saveVisibleColumns(DEFAULT_VISIBLE_KEYS);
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
  if (!el) return;
  el.addEventListener("input", renderCatalog);
  el.addEventListener("change", renderCatalog);
});

// --- Add Form & Live Preview ---
function updatePreview() {
  const score = computeHealthScore(
    document.getElementById("fNutri")?.value,
    document.getElementById("fYuka")?.value,
    document.getElementById("fOff")?.value,
    document.getElementById("fEpi")?.value
  );
  setText("previewScore", score.toFixed(1));
}

["fNutri", "fYuka", "fOff", "fEpi"].forEach((id) => {
  document.getElementById(id)?.addEventListener("input", updatePreview);
});

document.getElementById("gSalt")?.addEventListener("input", (e) => {
  const saltVal = parseFloat(e.currentTarget.value);
  const sodiumMg = Number.isFinite(saltVal) && saltVal > 0 ? saltVal * 400 : 0;
  setText("saltToSodiumHint", `= ${Math.round(sodiumMg)} mg sodium`);
});

document.getElementById("addFoodForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nutri = document.getElementById("fNutri").value;
  const yuka = parseFloat(document.getElementById("fYuka").value);
  const off = parseFloat(document.getElementById("fOff").value);
  const epi = parseFloat(document.getElementById("fEpi").value);
  const item = {
    name: document.getElementById("fName").value.trim(),
    qtyLabel: (document.getElementById("fQtyLabel")?.value || "").trim(),
    nutri,
    yuka,
    off,
    epi,
    healthScore: computeHealthScore(nutri, yuka, off, epi),
    grams: parseFloat(document.getElementById("fGrams").value) || 0,
    freq: parseFloat(document.getElementById("fFreq").value) || 0
  };
  await appendFoodRow(item);
  e.target.reset();
  setText("saltToSodiumHint", "= 0 mg sodium");
  updatePreview();
});

// --- Open Food Facts Barcode Scanner ---
document.getElementById("scanBarcodeBtn")?.addEventListener("click", async () => {
  const readerEl = document.getElementById("reader");
  const stopBtn = document.getElementById("stopScanBtn");
  const statusEl = document.getElementById("offStatus");

  readerEl?.classList.remove("hidden");
  stopBtn?.classList.remove("hidden");
  if (statusEl) statusEl.textContent = "Point camera at a product barcode...";

  html5QrCode = new Html5Qrcode("reader");
  await html5QrCode.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: { width: 250, height: 140 } },
    async (barcode) => {
      await stopScanner();
      if (statusEl) statusEl.textContent = `Barcode ${barcode} found — fetching Open Food Facts...`;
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

async function lookupOpenFoodFacts(barcode) {
  const statusEl = document.getElementById("offStatus");
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
    const data = await res.json();
    if (data.status !== 1 || !data.product) {
      if (statusEl) statusEl.textContent = "Product not found in Open Food Facts. Enter details manually.";
      return;
    }
    const p = data.product;
    const nameEl = document.getElementById("fName");
    if (nameEl) nameEl.value = p.product_name || p.generic_name || "";
    const nutriEl = document.getElementById("fNutri");
    if (nutriEl && p.nutriscore_grade && NUTRI_MAP[p.nutriscore_grade.toUpperCase()] !== undefined) {
      nutriEl.value = p.nutriscore_grade.toUpperCase();
    }
    const novaMap = { 1: 95, 2: 75, 3: 50, 4: 20 };
    const offEl = document.getElementById("fOff");
    if (offEl && p.nova_group && novaMap[p.nova_group]) {
      offEl.value = novaMap[p.nova_group];
    }
    updatePreview();
    if (statusEl) statusEl.textContent = `Loaded "${p.product_name || barcode}" from Open Food Facts! Add Yuka & Epi Score.`;
  } catch (_) {
    if (statusEl) statusEl.textContent = "Error querying Open Food Facts.";
  }
}

// --- Tabs & Init ---
function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tabName));
  document.querySelectorAll(".tab-content").forEach((c) => c.classList.toggle("active", c.id === `tab-${tabName}`));
  if (tabName === "catalog") {
    requestAnimationFrame(syncTopScrollBar);
  }
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

window.addEventListener("load", () => {
  loadSettingsUI();
  syncColumnControls();
  syncTopMetricUI();
  syncTopSortBtnUI();
  setSortDirection(getSortDirection());
  updateSortSummary(currentSortField, getSortDirection());
  updatePreview();
  setTimeout(initGoogleAuth, 600);
});
