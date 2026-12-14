const SCOPES = "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly";
const NUTRI_MAP = { A: 100, B: 75, C: 50, D: 25, E: 0 };
const NUTRI_RANK = { A: 5, B: 4, C: 3, D: 2, E: 1 };

const MEAL_SHEET_NAME = "MealPlan";
const RECIPES_SHEET_NAME = "MealRecipes";
const RECIPES_STORAGE_KEY = "fht_meal_recipes";
const MEAL_WEEKS = [1, 2, 3, 4];
const MEAL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MEAL_PERIODS = ["Breakfast", "Lunch", "Snack", "Dinner"];

const CORE_COLUMNS = [
  { key: "nutri", label: "Nutri" },
  { key: "yuka", label: "Yuka" },
  { key: "off", label: "OFF" },
  { key: "epi", label: "Epi Score" },
  { key: "healthScore", label: "Health Score" }
];

const QUANTITY_COLUMNS = [
  { key: "qtyLabel", label: "Base Unit" },
  { key: "grams", label: "Base Qty (g)" },
  { key: "price", label: "Price (€)" },
  { key: "ratio", label: "Monthly Ratio" },
  { key: "monthlyGrams", label: "Monthly Qty (g)" }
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

const READONLY_DETAIL_KEYS = new Set(["ratio", "healthScore", "monthlyGrams", "impact"]);
const NUTRIENT_OR_ENERGY_KEYS = new Set([
  ...NUTRIENT_COLUMNS.map((c) => c.key),
  ...ENERGY_COLUMNS.map((c) => c.key)
]);

const DEFAULT_VISIBLE_KEYS = [
  "nutri",
  "yuka",
  "off",
  "epi",
  "healthScore",
  "impact"
];

const MONTHLY_NUTRIENT_TARGETS = [
  { key: "fiber", target: 700 },
  { key: "protein", target: 1568 },
  { key: "potassium", target: 98000 },
  { key: "magnesium", target: 9800 },
  { key: "calcium", target: 28000 },
  { key: "iron", target: 308 },
  { key: "vitC", target: 2800 },
  { key: "vitA", target: 21000 },
  { key: "vitB12", target: 112 }
];

const MONTHLY_GUARDRAIL_LIMITS = [
  { key: "calories", limit: 56000 },
  { key: "totalFat", limit: 1960 },
  { key: "satFat", limit: 616 },
  { key: "carbs", limit: 7280 },
  { key: "sugars", limit: 2520 },
  { key: "sodium", limit: 56000 }
];

const PER_100G_NUTRIENT_GOOD = {
  fiber: 6,
  protein: 10,
  potassium: 300,
  magnesium: 50,
  calcium: 120,
  iron: 2.1,
  vitC: 12,
  vitA: 120,
  vitB12: 0.4
};

const PER_100G_NUTRIENT_WARN = {
  fiber: 3,
  protein: 5,
  potassium: 150,
  magnesium: 25,
  calcium: 60,
  iron: 1.0,
  vitC: 6,
  vitA: 60,
  vitB12: 0.2
};

const PER_100G_GUARDRAIL_BAD = {
  calories: 350,
  totalFat: 17.5,
  satFat: 5,
  carbs: 45,
  sugars: 22.5,
  sodium: 600
};

const PER_100G_GUARDRAIL_WARN = {
  calories: 200,
  totalFat: 8,
  satFat: 1.5,
  carbs: 20,
  sugars: 5,
  sodium: 120
};

const COLS_STORAGE_KEY = "fht_visible_columns";
const TOP_METRIC_STORAGE_KEY = "fht_top_metric";
const PHOTOS_STORAGE_KEY = "fht_product_photos";
const SERVING_GRAMS_PER_DAY_DIVISOR = 28 * 236.109032; // 4-week monthly equivalent (~5.7 servings/day)

let tokenClient = null;
let accessToken = null;
let foods = []; // Individual food items only (saved meals never added here)
let mealEntries = []; // { id, week, day, period, foodName, units, qtyLabel, recipeId?, recipeName? }
let savedRecipes = loadSavedRecipes(); // { id, name, notes, ingredients: [{ foodName, units }] }
let draftRecipeIngredients = []; // { foodName, units }
let lookupByName = {};
let lookupHeaders = [];
let lookupRowIndexByKey = {};
let headerMap = {};
let selectedFoodName = null;
let detailPhotoIndex = 0;
let currentDetailPhotos = [];
const openDashboardPanels = new Set(); // contains "coverage" and/or "guardrail"
let topMetric = localStorage.getItem(TOP_METRIC_STORAGE_KEY) || "impact";
let topSortDir = "desc"; // "desc" | "asc"
let currentSortField = "healthScore";
let editingDetailField = null; // { foodName, fieldKey }
let isSavingDetailField = false;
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

function colIndexToLetter(idx) {
  let num = idx + 1;
  let letters = "";
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters || "A";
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

// --- Saved Meals / Recipes Persistence & Helpers ---
function loadSavedRecipes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECIPES_STORAGE_KEY));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((r, idx) => ({
        id: String(r?.id || `recipe-${idx + 1}`),
        name: String(r?.name || "").trim(),
        notes: String(r?.notes || "").trim(),
        ingredients: Array.isArray(r?.ingredients)
          ? r.ingredients
              .map((ing) => ({
                foodName: String(ing?.foodName || "").trim(),
                units: Math.max(0.05, parseNum(ing?.units) ?? 1)
              }))
              .filter((ing) => ing.foodName)
          : []
      }))
      .filter((r) => r.name && r.ingredients.length > 0);
  } catch (_) {
    return [];
  }
}

function saveRecipesToLocal() {
  try {
    localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(savedRecipes));
  } catch (_) {}
}

function parseRecipeRows(values) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const parsed = [];
  values.slice(1).forEach((row, idx) => {
    const name = String(row?.[0] ?? "").trim();
    const rawJson = String(row?.[1] ?? "").trim();
    const notes = String(row?.[2] ?? "").trim();
    if (!name || !rawJson) return;
    try {
      const ings = JSON.parse(rawJson);
      if (!Array.isArray(ings)) return;
      const cleanIngs = ings
        .map((ing) => ({
          foodName: String(ing?.foodName || "").trim(),
          units: Math.max(0.05, parseNum(ing?.units) ?? 1)
        }))
        .filter((ing) => ing.foodName);
      if (cleanIngs.length > 0) {
        parsed.push({
          id: `sheet-recipe-${idx + 1}-${slugifyFoodName(name)}`,
          name,
          notes,
          ingredients: cleanIngs
        });
      }
    } catch (_) {}
  });
  return parsed;
}

async function ensureSheetTabExists(sheetId, tabTitle) {
  if (!accessToken || !sheetId || !tabTitle) return false;
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!metaRes.ok) return false;
  const meta = await metaRes.json();
  const exists = Array.isArray(meta.sheets) &&
    meta.sheets.some((s) => s.properties?.title === tabTitle);
  if (exists) return true;

  const addRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabTitle } } }]
      })
    }
  );
  return addRes.ok;
}

async function persistRecipesToSheet() {
  saveRecipesToLocal();
  if (!accessToken) return;
  const { sheetId } = getSettings();
  await ensureSheetTabExists(sheetId, RECIPES_SHEET_NAME);

  const headerRow = ["Meal Name", "Ingredients JSON", "Notes"];
  const dataRows = savedRecipes.map((r) => [
    r.name,
    JSON.stringify(r.ingredients),
    r.notes || ""
  ]);
  const allValues = [headerRow, ...dataRows];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(RECIPES_SHEET_NAME)}!A1:C500:clear`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  ).catch(() => {});

  const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(RECIPES_SHEET_NAME)}!A1:C${allValues.length}?valueInputOption=USER_ENTERED`;
  await fetch(writeUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ values: allValues })
  }).catch(() => {});
}

async function fetchRecipesFromSheet() {
  if (!accessToken) return;
  const { sheetId } = getSettings();
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(RECIPES_SHEET_NAME)}!A1:C500`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null);
  if (!res || !res.ok) return;
  const data = await res.json();
  const sheetRecipes = parseRecipeRows(data.values || []);
  if (sheetRecipes.length > 0) {
    savedRecipes = sheetRecipes;
    saveRecipesToLocal();
    renderMealPlan();
  }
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
  if (field === "name") return "Product Name";
  if (field === "qtyLabel") return "Quantity Label";
  if (field === "grams") return "Quantity (grams)";
  if (field === "price") return "Price (€)";
  if (field === "ratio") return "Monthly Ratio";
  if (field === "monthlyGrams") return "Monthly Quantity (g)";
  if (field === "nutri") return "Nutri-Score";
  if (field === "yuka") return "Yuka Score";
  if (field === "off") return "Open Food Facts";
  if (field === "epi") return "Epi Score";
  if (field === "healthScore") return "Health Score";
  if (field === "impact") return "Dietary Impact";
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

async function migratePhotosToNewDriveFolder(oldFolderSetting, newFolderSetting) {
  if (!accessToken) return { moved: 0, skipped: 0 };
  const newFolderId = await resolveDriveFolderId(newFolderSetting);
  if (!newFolderId) return { moved: 0, skipped: 0 };

  const oldFolderId = oldFolderSetting ? await resolveDriveFolderId(oldFolderSetting) : null;
  if (oldFolderId && oldFolderId === newFolderId) return { moved: 0, skipped: 0 };

  // Collect all known Drive file IDs from local productPhotos + Drive search in oldFolder (or matching food slugs in root)
  const fileIdsToMove = new Set();
  Object.values(productPhotos).forEach((url) => {
    const id = extractDriveFileIdFromUrl(url);
    if (id && !hiddenDrivePhotoIds.has(id)) fileIdsToMove.add(id);
  });

  if (oldFolderId) {
    const q = encodeURIComponent(`'${oldFolderId}' in parents and mimeType contains 'image/' and trashed = false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=100`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    }).catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      (data.files || []).forEach((f) => {
        if (f.id && !hiddenDrivePhotoIds.has(f.id)) fileIdsToMove.add(f.id);
      });
    }
  } else if (foods.length > 0) {
    // Also look in root for images matching tracked food slugs when moving from unset/root folder
    const q = encodeURIComponent(`'root' in parents and mimeType contains 'image/' and trashed = false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=100`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    }).catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      const slugs = foods.map((f) => slugifyFoodName(f.name)).filter(Boolean);
      (data.files || []).forEach((f) => {
        if (!f.id || hiddenDrivePhotoIds.has(f.id)) return;
        const fname = normKey(f.name || "");
        if (slugs.some((s) => fname.startsWith(s + "-") || fname.includes(s))) {
          fileIdsToMove.add(f.id);
        }
      });
    }
  }

  let moved = 0;
  let skipped = 0;
  for (const fileId of fileIdsToMove) {
    try {
      const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,parents`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!metaRes.ok) {
        skipped++;
        continue;
      }
      const meta = await metaRes.json();
      const currentParents = Array.isArray(meta.parents) ? meta.parents : [];
      if (currentParents.includes(newFolderId)) continue;

      const removeParents = currentParents.join(",");
      const patchUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?addParents=${encodeURIComponent(newFolderId)}${removeParents ? `&removeParents=${encodeURIComponent(removeParents)}` : ""}&fields=id`;
      const patchRes = await fetch(patchUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({})
      });
      if (patchRes.ok) moved++;
      else skipped++;
    } catch (_) {
      skipped++;
    }
  }
  return { moved, skipped };
}

document.getElementById("saveSettingsBtn")?.addEventListener("click", async () => {
  const prevDriveFolder = (localStorage.getItem("fht_drive_folder") || "").trim();
  const nextDriveFolder = (document.getElementById("driveFolderInput")?.value || "").trim();

  localStorage.setItem("fht_client_id", (document.getElementById("clientIdInput")?.value || "").trim());
  localStorage.setItem("fht_sheet_id", (document.getElementById("sheetIdInput")?.value || "").trim());
  localStorage.setItem("fht_sheet_name", (document.getElementById("sheetNameInput")?.value || "").trim() || "Overall");
  localStorage.setItem("fht_drive_folder", nextDriveFolder);
  resolvedDriveFolderCache = { key: "", id: null };
  Object.keys(driveGalleryCache).forEach((k) => delete driveGalleryCache[k]);
  document.getElementById("settingsPanel")?.classList.add("hidden");

  if (accessToken) {
    if (prevDriveFolder !== nextDriveFolder && nextDriveFolder) {
      setStatus("Moving Drive photos to new folder...");
      const { moved } = await migratePhotosToNewDriveFolder(prevDriveFolder, nextDriveFolder);
      resolvedDriveFolderCache = { key: "", id: null };
      Object.keys(driveGalleryCache).forEach((k) => delete driveGalleryCache[k]);
      setStatus(moved > 0 ? `Moved ${moved} photo(s) to "${nextDriveFolder}"` : `Folder updated to "${nextDriveFolder}"`);
    }
    fetchSheetData();
  } else {
    initGoogleAuth();
    requestToken();
  }
});

// --- Google OAuth Session Persistence & Silent Refresh ---
const AUTH_SESSION_STORAGE_KEY = "fht_google_oauth_session_v1";
let tokenExpiryMs = 0;
let silentRefreshAttempted = false;

function savePersistedAccessToken(token, expiresInSec = 3600) {
  if (!token) return;
  const ttlSec = Math.max(60, Number(expiresInSec) || 3600);
  tokenExpiryMs = Date.now() + ttlSec * 1000;
  try {
    localStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({ accessToken: token, expiresAt: tokenExpiryMs })
    );
  } catch (_) {}
}

function clearPersistedAccessToken() {
  accessToken = null;
  tokenExpiryMs = 0;
  try {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch (_) {}
}

function loadPersistedAccessToken() {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTH_SESSION_STORAGE_KEY));
    if (!raw || typeof raw.accessToken !== "string" || !raw.accessToken) return "";
    const expiresAt = Number(raw.expiresAt) || 0;
    // Keep token if it still has at least 30 seconds left
    if (expiresAt > Date.now() + 30000) {
      tokenExpiryMs = expiresAt;
      return raw.accessToken;
    }
  } catch (_) {}
  return "";
}

async function clearAppCachesOnLogin() {
  resolvedDriveFolderCache = { key: "", id: null };
  Object.keys(driveGalleryCache).forEach((k) => delete driveGalleryCache[k]);
  currentDetailPhotos = [];
  detailPhotoIndex = 0;

  if (typeof window !== "undefined" && "caches" in window && typeof caches.keys === "function") {
    try {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
    } catch (_) {}
  }
}

function markConnectedUi(statusMessage = "") {
  const authBtn = document.getElementById("authBtn");
  if (authBtn) authBtn.textContent = "Connected ✓";
  if (statusMessage) setStatus(statusMessage);
}

function initGoogleAuth() {
  const { clientId } = getSettings();
  if (!clientId || !window.google?.accounts?.oauth2) return;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) {
        if (resp.error === "popup_closed_by_user" || resp.error === "access_denied" || resp.error === "interaction_required") {
          setStatus("Sign in with Google required to sync");
        } else {
          setStatus("Auth error: " + resp.error);
        }
        return;
      }
      accessToken = resp.access_token;
      savePersistedAccessToken(resp.access_token, resp.expires_in);
      silentRefreshAttempted = true;
      void clearAppCachesOnLogin().finally(() => {
        markConnectedUi("Synced with Google Sheets");
        fetchSheetData();
      });
    }
  });
}

function restoreSessionOnLoad() {
  const savedToken = loadPersistedAccessToken();
  initGoogleAuth();
  if (savedToken) {
    accessToken = savedToken;
    markConnectedUi("Restored session — syncing...");
    fetchSheetData();
    return;
  }

  // Try silent token renewal once if Google Identity Services is ready and a Client ID is saved
  const { clientId } = getSettings();
  if (clientId && window.google?.accounts?.oauth2 && !silentRefreshAttempted) {
    silentRefreshAttempted = true;
    try {
      if (!tokenClient) initGoogleAuth();
      tokenClient?.requestAccessToken({ prompt: "none" });
    } catch (_) {}
  }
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

// --- Scoring & Monthly Quantity Normalization ---
function computeHealthScore(nutriGrade, yuka, off, epi) {
  const nutriNum = NUTRI_MAP[(nutriGrade || "C").toUpperCase()] ?? 50;
  return (nutriNum + Number(yuka || 0) + Number(off || 0) + Number(epi || 50)) / 4;
}

function computeDietaryImpact(healthScore, monthlyGrams) {
  return (Number(healthScore || 0) - 50) * (Number(monthlyGrams || 0) / 100);
}

function getMealPlanMonthlyRatioSum(foodName) {
  const target = normKey(foodName);
  if (!target || !Array.isArray(mealEntries) || !mealEntries.length) return null;
  let sum = 0;
  let matched = false;
  for (const entry of mealEntries) {
    if (normKey(entry.foodName) === target) {
      const u = parseNum(entry.units);
      sum += u !== null && u > 0 ? u : 1;
      matched = true;
    }
  }
  return matched ? sum : null;
}

function resolveMonthlyGramsFromRow(row, map, grams, ratio, foodName = "") {
  const planRatio = getMealPlanMonthlyRatioSum(foodName);
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  if (planRatio !== null) {
    return g * planRatio;
  }
  if (map.monthlyQty >= 0 && row[map.monthlyQty] !== undefined && row[map.monthlyQty] !== "") {
    const parsedMonthly = parseNum(row[map.monthlyQty]);
    if (parsedMonthly !== null && parsedMonthly >= 0) {
      return parsedMonthly;
    }
  }
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 0;
  return g * r;
}

function getEffectiveMonthlyRatio(food) {
  const planRatio = getMealPlanMonthlyRatioSum(food?.name);
  if (planRatio !== null) return planRatio;
  const direct = parseNum(food?.ratio);
  if (direct !== null && direct >= 0) return direct;
  return 0;
}

function getEffectiveMonthlyGrams(food) {
  const g = parseNum(food?.grams) ?? 0;
  const planRatio = getMealPlanMonthlyRatioSum(food?.name);
  if (planRatio !== null) {
    return g * planRatio;
  }
  const direct = parseNum(food?.monthlyGrams);
  if (direct !== null && direct >= 0) return direct;
  const r = parseNum(food?.ratio) ?? 0;
  return g * r;
}

function formatEuroVal(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "€0.00";
  return `€${n.toFixed(2)}`;
}

function getFoodMonthlyCost(food) {
  const price = parseNum(food?.price) ?? 0;
  const baseGrams = parseNum(food?.grams) ?? 0;
  const mGrams = getEffectiveMonthlyGrams(food);
  if (price <= 0 || baseGrams <= 0 || mGrams <= 0) return 0;
  return price * (mGrams / baseGrams);
}

function computeTotalMonthlyCost(foodList = foods) {
  if (!Array.isArray(foodList)) return 0;
  return foodList.reduce((sum, f) => sum + getFoodMonthlyCost(f), 0);
}

function recalculateMonthlyMetricsForAllFoods() {
  for (const f of foods) {
    const planRatio = getMealPlanMonthlyRatioSum(f.name);
    if (planRatio !== null) {
      f.ratio = planRatio;
    }
    const mGrams = getEffectiveMonthlyGrams(f);
    f.monthlyGrams = mGrams;
    f.healthScore = computeHealthScore(f.nutri, f.yuka, f.off, f.epi);
    f.impact = computeDietaryImpact(f.healthScore, mGrams);
  }
}

function parseLookupSheet(values) {
  const map = {};
  const rowIndexMap = {};
  if (!Array.isArray(values) || values.length < 2) {
    return { map, rowIndexMap, headers: [] };
  }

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
    satFat: (h) => h.includes("saturated fat") || h === "sat fat",
    carbs: (h) => h.includes("carbohydrate") || h === "carbs",
    sugars: (h) => h.includes("sugar"),
    sodium: (h) => h.includes("sodium")
  };

  const idxByKey = {};
  Object.entries(colMatchers).forEach(([key, fn]) => {
    idxByKey[key] = headers.findIndex(fn);
  });

  values.slice(1).forEach((row, i) => {
    const rawName = row[nameIdx];
    const k = normKey(rawName);
    if (!k) return;
    rowIndexMap[k] = i + 2;
    const entry = {};
    Object.entries(idxByKey).forEach(([key, idx]) => {
      if (idx >= 0) {
        const n = parseNum(row[idx]);
        if (n !== null) entry[key] = n;
      }
    });
    map[k] = entry;
  });

  return { map, rowIndexMap, headers };
}

// --- Monthly Meal Creator, Saved Recipes & Google Sheets Persistence ---
let activeMealWeekFilter = 0; // 0 = all 4 weeks, 1..4 = specific week
let editingMealEntryId = null;
let movingMealEntryId = null;

function normalizePeriod(raw) {
  const k = normKey(raw);
  if (k === "breakfast") return "Breakfast";
  if (k === "lunch" || k === "launch") return "Lunch";
  if (k === "snack" || k === "snacks") return "Snack";
  if (k === "dinner") return "Dinner";
  return null;
}

function normalizeDay(raw) {
  const k = normKey(raw);
  const found = MEAL_DAYS.find((d) => d.toLowerCase() === k || d.toLowerCase().startsWith(k));
  return found || null;
}

function findFoodByName(name) {
  const k = normKey(name);
  return foods.find((f) => normKey(f.name) === k) || null;
}

function findRecipeByValue(val) {
  const raw = String(val ?? "").trim();
  if (!raw) return null;
  const stripped = raw.startsWith("meal:") ? raw.slice(5) : raw;
  const k = normKey(stripped);
  return savedRecipes.find((r) => r.id === raw || r.id === stripped || normKey(r.name) === k) || null;
}

function refreshMealEntriesQuantityLabels(targetFoodName = "") {
  if (!Array.isArray(mealEntries) || !mealEntries.length) return false;
  const targetKey = normKey(targetFoodName);
  let changed = false;
  for (const entry of mealEntries) {
    if (!entry || !entry.foodName) continue;
    if (targetKey && normKey(entry.foodName) !== targetKey) continue;
    const nextLabel = formatMealQuantityText(entry.foodName, entry.units);
    if (entry.qtyLabel !== nextLabel) {
      entry.qtyLabel = nextLabel;
      changed = true;
    }
  }
  return changed;
}

function formatMealQuantityText(foodName, units) {
  const u = Math.max(0.05, Number(units) || 1);
  const food = findFoodByName(foodName);
  const baseLabel = (food?.qtyLabel || "").trim();
  const unitStr = formatMetricVal(u);

  if (baseLabel) {
    const leadingMatch = baseLabel.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
    if (leadingMatch) {
      const baseNum = parseFloat(leadingMatch[1].replace(",", "."));
      const suffix = leadingMatch[2] || "";
      if (Number.isFinite(baseNum) && baseNum > 0) {
        const scaled = formatMetricVal(baseNum * u);
        return `${scaled}${suffix}`;
      }
    }
    return `${unitStr} × ${baseLabel}`;
  }

  if (food?.grams) {
    return `${formatMetricVal((Number(food.grams) || 0) * u)}g`;
  }
  return `${unitStr} ×`;
}

function formatRecipeQuantitySummary(recipe, multiplier = 1) {
  if (!recipe || !Array.isArray(recipe.ingredients)) return `${formatMetricVal(multiplier)}×`;
  const mult = Math.max(0.05, Number(multiplier) || 1);
  const parts = recipe.ingredients.map((ing) => {
    const scaled = Math.max(0.05, (Number(ing.units) || 1) * mult);
    return `${formatMealQuantityText(ing.foodName, scaled)} ${ing.foodName}`;
  });
  return `${formatMetricVal(mult)}× (${parts.join(", ")})`;
}

function parseMealPlanRows(values) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const parsed = [];
  values.slice(1).forEach((row, idx) => {
    const week = parseInt(String(row?.[0] ?? "").trim(), 10);
    const day = normalizeDay(row?.[1]);
    const period = normalizePeriod(row?.[2]);
    const foodName = String(row?.[3] ?? "").trim();
    const units = parseNum(row?.[4]) ?? 1;
    const qtyLabel = String(row?.[5] ?? "").trim();
    const recipeName = String(row?.[6] ?? "").trim();

    if (!MEAL_WEEKS.includes(week) || !day || !period || !foodName) return;
    const safeUnits = units > 0 ? units : 1;
    const matchedFood = findFoodByName(foodName);
    const dynamicQtyLabel = matchedFood ? formatMealQuantityText(foodName, safeUnits) : (qtyLabel || formatMealQuantityText(foodName, safeUnits));
    parsed.push({
      id: `mp-${week}-${day}-${period}-${idx}`,
      week,
      day,
      period,
      foodName,
      units: safeUnits,
      qtyLabel: dynamicQtyLabel,
      recipeName: recipeName || ""
    });
  });
  return parsed;
}

async function persistMealPlanToSheet() {
  if (!accessToken) {
    setText("mealPlanStatus", "Updated locally (sign in with Google to sync MealPlan sheet).");
    return;
  }
  const { sheetId } = getSettings();
  await ensureSheetTabExists(sheetId, MEAL_SHEET_NAME);

  const headerRow = ["Week", "Day", "Period", "Food Name", "Units", "Quantity Label", "Meal Name"];
  const dataRows = mealEntries.map((e) => [
    e.week,
    e.day,
    e.period,
    e.foodName,
    e.units,
    e.qtyLabel || formatMealQuantityText(e.foodName, e.units),
    e.recipeName || ""
  ]);
  const allValues = [headerRow, ...dataRows];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(MEAL_SHEET_NAME)}!A1:G1000:clear`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  ).catch(() => {});

  const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(MEAL_SHEET_NAME)}!A1:G${allValues.length}?valueInputOption=USER_ENTERED`;
  const res = await fetch(writeUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ values: allValues })
  });

  if (res.ok) {
    setText("mealPlanStatus", `Synced ${mealEntries.length} meal entries to "${MEAL_SHEET_NAME}" • ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
  } else {
    const err = await res.json().catch(() => ({}));
    setText("mealPlanStatus", "MealPlan sync error: " + (err.error?.message || "Unknown error"));
  }
}

async function fetchMealPlanData() {
  if (!accessToken) return;
  const { sheetId } = getSettings();
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(MEAL_SHEET_NAME)}!A1:G1000`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null);
  if (!res || !res.ok) {
    setText("mealPlanStatus", `Ready to create "${MEAL_SHEET_NAME}" tab as you add meals.`);
    renderMealPlan();
    return;
  }
  const data = await res.json();
  mealEntries = parseMealPlanRows(data.values || []);
  recalculateMonthlyMetricsForAllFoods();
  setText("mealPlanStatus", `Loaded ${mealEntries.length} meal entries from "${MEAL_SHEET_NAME}"`);
  renderApp();
}

// Adds a saved meal into a period slot: displays the meal name in the slot while logging each ingredient's scaled units for monthly ratio & KPI calculations
function addSavedRecipeToSlot(recipe, week, day, period, multiplier = 1) {
  if (!recipe || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length) return;
  const mult = Math.max(0.05, Number(multiplier) || 1);
  const validWeek = MEAL_WEEKS.includes(Number(week)) ? Number(week) : 1;
  const validDay = normalizeDay(day) || "Monday";
  const validPeriod = normalizePeriod(period) || "Lunch";
  const batchId = `meal-batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  recipe.ingredients.forEach((ing, i) => {
    const scaledUnits = Math.max(0.05, (Number(ing.units) || 1) * mult);
    mealEntries.push({
      id: `mp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      week: validWeek,
      day: validDay,
      period: validPeriod,
      foodName: ing.foodName,
      units: scaledUnits,
      qtyLabel: formatMealQuantityText(ing.foodName, scaledUnits),
      recipeId: recipe.id,
      recipeName: recipe.name,
      recipeBatchId: batchId,
      recipeMult: mult
    });
  });
}

function ensureDraftIngredients() {
  if (!Array.isArray(draftRecipeIngredients) || draftRecipeIngredients.length === 0) {
    const defaultFood = foods[0]?.name || "";
    draftRecipeIngredients = [{ foodName: defaultFood, units: 1 }];
  }
}

function renderDraftIngredientsList() {
  const listEl = document.getElementById("recipeIngredientsList");
  if (!listEl) return;
  ensureDraftIngredients();

  const sortedDraftFoods = [...foods].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
  );
  const foodOptionsHtml = sortedDraftFoods.length > 0
    ? sortedDraftFoods.map((f) => {
        const qBadge = f.qtyLabel ? ` (${f.qtyLabel})` : "";
        return `<option value="${escapeHtml(f.name)}">${escapeHtml(f.name + qBadge)}</option>`;
      }).join("")
    : `<option value="">No foods available</option>`;

  listEl.innerHTML = draftRecipeIngredients.map((ing, idx) => {
    const matched = foods.some((f) => normKey(f.name) === normKey(ing.foodName));
    const selectedVal = matched ? ing.foodName : (foods[0]?.name || "");
    const options = matched || !ing.foodName
      ? foodOptionsHtml
      : `<option value="${escapeHtml(ing.foodName)}" selected>${escapeHtml(ing.foodName)}</option>${foodOptionsHtml}`;

    return `
      <div class="recipe-ingredient-row" data-ing-idx="${idx}">
        <select class="recipe-ing-food" aria-label="Ingredient ${idx + 1}">
          ${options.replace(`value="${escapeHtml(selectedVal)}"`, `value="${escapeHtml(selectedVal)}" selected`)}
        </select>
        <input type="number" class="recipe-ing-units" min="0.05" step="0.05" value="${escapeHtml(String(ing.units ?? 1))}" aria-label="Ingredient ${idx + 1} units" />
        <button type="button" class="meal-remove-btn remove-recipe-ing-btn" data-remove-ing="${idx}" title="Remove ingredient">✕</button>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll(".recipe-ingredient-row").forEach((row) => {
    const idx = Number(row.dataset.ingIdx);
    const sel = row.querySelector(".recipe-ing-food");
    const inp = row.querySelector(".recipe-ing-units");
    sel?.addEventListener("change", () => {
      if (draftRecipeIngredients[idx]) draftRecipeIngredients[idx].foodName = sel.value;
    });
    inp?.addEventListener("input", () => {
      if (draftRecipeIngredients[idx]) {
        draftRecipeIngredients[idx].units = Math.max(0.05, parseFloat(inp.value) || 1);
      }
    });
  });

  listEl.querySelectorAll(".remove-recipe-ing-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.removeIng);
      if (draftRecipeIngredients.length > 1) {
        draftRecipeIngredients.splice(idx, 1);
      } else {
        draftRecipeIngredients = [{ foodName: foods[0]?.name || "", units: 1 }];
      }
      renderDraftIngredientsList();
    });
  });
}

function resetRecipeForm() {
  const editIdEl = document.getElementById("recipeEditId");
  const nameEl = document.getElementById("recipeNameInput");
  const notesEl = document.getElementById("recipeNotesInput");
  const saveBtn = document.getElementById("saveRecipeBtn");
  const cancelBtn = document.getElementById("cancelEditRecipeBtn");

  if (editIdEl) editIdEl.value = "";
  if (nameEl) nameEl.value = "";
  if (notesEl) notesEl.value = "";
  if (saveBtn) saveBtn.textContent = "Save Meal";
  cancelBtn?.classList.add("hidden");

  draftRecipeIngredients = [{ foodName: foods[0]?.name || "", units: 1 }];
  renderDraftIngredientsList();
}

const expandedRecipeIds = new Set();

function renderSavedRecipesUI() {
  setText("savedRecipesCount", String(savedRecipes.length));
  renderDraftIngredientsList();

  const listEl = document.getElementById("savedRecipesList");
  if (!listEl) return;

  if (savedRecipes.length === 0) {
    listEl.innerHTML = `<p class="hint" style="margin:0;">No saved meals yet. Create one below to select it from any meal dropdown.</p>`;
    return;
  }

  const sortedSavedRecipes = [...savedRecipes].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
  );

  listEl.innerHTML = sortedSavedRecipes.map((r) => {
    const isExpanded = expandedRecipeIds.has(r.id);
    const ingCount = r.ingredients.length;
    const ingHtml = isExpanded
      ? `<ul class="saved-recipe-ing-list">${r.ingredients.map((ing) => {
          const qtyText = formatMealQuantityText(ing.foodName, ing.units);
          return `<li><strong>${escapeHtml(ing.foodName)}</strong> — ${escapeHtml(qtyText)} (${formatMetricVal(ing.units)}×)</li>`;
        }).join("")}</ul>`
      : "";

    const isMealCardMatch = recipeMatchesFinderQuery(r, mealPlanFinderQuery);
    return `
      <div class="saved-recipe-card${isMealCardMatch ? " meal-finder-match" : ""}" data-recipe-id="${escapeHtml(r.id)}">
        <div class="saved-recipe-top">
          <div>
            <div class="saved-recipe-title">${escapeHtml(r.name)}</div>
            ${r.notes ? `<div class="saved-recipe-notes">${escapeHtml(r.notes)}</div>` : ""}
          </div>
          <button type="button" class="btn btn-sm btn-ghost toggle-recipe-ing-btn" data-recipe-id="${escapeHtml(r.id)}" aria-expanded="${isExpanded}" title="${isExpanded ? "Hide ingredients" : "Show ingredients"}">
            ${isExpanded ? "▾" : "▸"} ${ingCount}
          </button>
        </div>
        ${ingHtml}
        <div class="saved-recipe-actions">
          <button type="button" class="btn btn-sm btn-ghost edit-recipe-btn" data-recipe-id="${escapeHtml(r.id)}">Edit</button>
          <button type="button" class="btn btn-sm btn-ghost delete-recipe-btn" data-recipe-id="${escapeHtml(r.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll(".toggle-recipe-ing-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.recipeId;
      if (!id) return;
      if (expandedRecipeIds.has(id)) {
        expandedRecipeIds.delete(id);
      } else {
        expandedRecipeIds.add(id);
      }
      renderSavedRecipesUI();
    });
  });

  listEl.querySelectorAll(".edit-recipe-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const recipe = savedRecipes.find((r) => r.id === btn.dataset.recipeId);
      if (!recipe) return;
      document.getElementById("recipeEditId").value = recipe.id;
      document.getElementById("recipeNameInput").value = recipe.name;
      document.getElementById("recipeNotesInput").value = recipe.notes || "";
      document.getElementById("saveRecipeBtn").textContent = "Update Meal";
      document.getElementById("cancelEditRecipeBtn")?.classList.remove("hidden");
      draftRecipeIngredients = recipe.ingredients.map((i) => ({ foodName: i.foodName, units: i.units }));
      renderDraftIngredientsList();
      document.getElementById("recipeNameInput")?.focus();
    });
  });

  listEl.querySelectorAll(".delete-recipe-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.recipeId;
      expandedRecipeIds.delete(id);
      savedRecipes = savedRecipes.filter((r) => r.id !== id);
      if (document.getElementById("recipeEditId")?.value === id) {
        resetRecipeForm();
      }
      renderMealPlan();
      await persistRecipesToSheet();
    });
  });
}

document.getElementById("addRecipeIngredientBtn")?.addEventListener("click", () => {
  ensureDraftIngredients();
  draftRecipeIngredients.push({ foodName: foods[0]?.name || "", units: 1 });
  renderDraftIngredientsList();
});

document.getElementById("cancelEditRecipeBtn")?.addEventListener("click", resetRecipeForm);

document.getElementById("recipeBuilderForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = (document.getElementById("recipeNameInput")?.value || "").trim();
  const notes = (document.getElementById("recipeNotesInput")?.value || "").trim();
  const editId = (document.getElementById("recipeEditId")?.value || "").trim();

  const rowEls = Array.from(document.querySelectorAll("#recipeIngredientsList .recipe-ingredient-row"));
  const ingredients = rowEls
    .map((row) => ({
      foodName: (row.querySelector(".recipe-ing-food")?.value || "").trim(),
      units: Math.max(0.05, parseFloat(row.querySelector(".recipe-ing-units")?.value) || 1)
    }))
    .filter((ing) => ing.foodName);

  if (!name) {
    alert("Please enter a meal name.");
    return;
  }
  if (!ingredients.length) {
    alert("Please add at least one ingredient.");
    return;
  }

  let syncedMealEntries = false;
  if (editId) {
    const existing = savedRecipes.find((r) => r.id === editId);
    if (existing) {
      const prevName = existing.name;
      existing.name = name;
      existing.notes = notes;
      existing.ingredients = ingredients;
      syncedMealEntries = syncUpdatedRecipeAcrossMealPlan(existing, prevName);
    }
  } else {
    savedRecipes.push({
      id: `recipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      notes,
      ingredients
    });
  }

  resetRecipeForm();
  if (syncedMealEntries) {
    recalculateMonthlyMetricsForAllFoods();
    renderApp();
    await Promise.all([persistRecipesToSheet(), persistMealPlanToSheet()]);
  } else {
    renderMealPlan();
    await persistRecipesToSheet();
  }
});

function syncUpdatedRecipeAcrossMealPlan(recipe, previousName = "") {
  if (!recipe || !Array.isArray(recipe.ingredients) || !Array.isArray(mealEntries)) return false;

  const targetRecipeId = normKey(recipe.id);
  const targetRecipeName = normKey(recipe.name);
  const prevRecipeName = normKey(previousName);

  const isRecipeEntry = (entry) => {
    if (!entry) return false;
    const eId = normKey(entry.recipeId);
    const eName = normKey(entry.recipeName);
    if (targetRecipeId && eId && eId === targetRecipeId) return true;
    if (targetRecipeName && eName && eName === targetRecipeName) return true;
    if (prevRecipeName && eName && eName === prevRecipeName) return true;
    return false;
  };

  const matchingEntries = mealEntries.filter(isRecipeEntry);
  if (!matchingEntries.length) return false;

  const batchGroups = new Map();
  for (const entry of matchingEntries) {
    const cleanEntryName = entry.recipeName || recipe.name;
    const gKey = entry.recipeBatchId || `${normKey(cleanEntryName)}::${entry.week}::${entry.day}::${entry.period}`;
    if (!batchGroups.has(gKey)) {
      batchGroups.set(gKey, {
        week: entry.week,
        day: entry.day,
        period: entry.period,
        recipeBatchId: entry.recipeBatchId || gKey,
        mult: Math.max(0.05, parseNum(entry.recipeMult) ?? 1),
        baseId: entry.id
      });
    }
  }

  mealEntries = mealEntries.filter((entry) => !isRecipeEntry(entry));

  let idxCounter = 0;
  for (const grp of batchGroups.values()) {
    recipe.ingredients.forEach((ing, i) => {
      const cleanIngName = String(ing.foodName || "").trim();
      if (!cleanIngName) return;
      const scaledUnits = Math.max(0.05, (Number(ing.units) || 1) * grp.mult);
      mealEntries.push({
        id: i === 0 && grp.baseId ? grp.baseId : `mp-${Date.now()}-${idxCounter++}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        week: grp.week,
        day: grp.day,
        period: grp.period,
        foodName: cleanIngName,
        units: scaledUnits,
        qtyLabel: formatMealQuantityText(cleanIngName, scaledUnits),
        recipeId: recipe.id,
        recipeName: recipe.name,
        recipeBatchId: grp.recipeBatchId,
        recipeMult: grp.mult
      });
    });
  }

  return true;
}

function resyncAllSavedMealsInPlan() {
  if (!Array.isArray(savedRecipes) || !savedRecipes.length || !Array.isArray(mealEntries) || !mealEntries.length) {
    return 0;
  }
  let updatedCount = 0;
  for (const recipe of savedRecipes) {
    if (syncUpdatedRecipeAcrossMealPlan(recipe, recipe.name)) {
      updatedCount += 1;
    }
  }
  return updatedCount;
}

function bindResyncSavedMealsButton() {
  const btn = document.getElementById("resyncSavedMealsBtn");
  if (!btn || btn.dataset.resyncBound) return;
  btn.dataset.resyncBound = "1";
  btn.addEventListener("click", async () => {
    const count = resyncAllSavedMealsInPlan();
    recalculateMonthlyMetricsForAllFoods();
    renderApp();
    await persistMealPlanToSheet();
    setText(
      "mealPlanStatus",
      count > 0
        ? `Re-applied ${count} saved meal${count === 1 ? "" : "s"} to scheduled slots & recalculated monthly ratios.`
        : "No scheduled saved meals found to re-apply."
    );
  });
}

function syncMealWeekFilterButtons() {
  document.querySelectorAll(".meal-week-filter-btn").forEach((btn) => {
    const f = Number(btn.dataset.weekFilter) || 0;
    const active = f === activeMealWeekFilter;
    btn.classList.toggle("btn-secondary", active);
    btn.classList.toggle("btn-ghost", !active);
  });
}

// Groups slot items so a logged meal displays once by its meal name in the slot while still tracking each ingredient underneath
function groupSlotEntriesForDisplay(slotItems) {
  const groups = [];
  const batchMap = new Map();

  for (const item of slotItems) {
    if (item.recipeName) {
      const gKey = item.recipeBatchId || `${item.recipeName}::${item.week}::${item.day}::${item.period}`;
      if (!batchMap.has(gKey)) {
        const grp = {
          kind: "meal",
          key: gKey,
          displayName: item.recipeName,
          recipeId: item.recipeId || "",
          mult: item.recipeMult || 1,
          items: []
        };
        batchMap.set(gKey, grp);
        groups.push(grp);
      }
      batchMap.get(gKey).items.push(item);
    } else {
      groups.push({
        kind: "food",
        key: item.id,
        displayName: item.foodName,
        items: [item]
      });
    }
  }

  return groups;
}

let mealPlanFinderQuery = "";

function findMatchingRecipesForQuery(rawQuery) {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q || !Array.isArray(savedRecipes)) return [];
  return savedRecipes.filter((r) => {
    if (!r) return false;
    if (String(r.name || "").toLowerCase().includes(q)) return true;
    if (String(r.notes || "").toLowerCase().includes(q)) return true;
    return Array.isArray(r.ingredients) &&
      r.ingredients.some((ing) => String(ing.foodName || "").toLowerCase().includes(q));
  });
}

function recipeMatchesFinderQuery(recipe, rawQuery) {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q || !recipe) return false;
  if (String(recipe.name || "").toLowerCase().includes(q)) return true;
  if (String(recipe.notes || "").toLowerCase().includes(q)) return true;
  return Array.isArray(recipe.ingredients) &&
    recipe.ingredients.some((ing) => String(ing.foodName || "").toLowerCase().includes(q));
}

function resolveRecipeForEntryOrGroup(entryOrGrp) {
  if (!entryOrGrp || !Array.isArray(savedRecipes)) return null;
  const rId = normKey(entryOrGrp.recipeId);
  const rName = normKey(entryOrGrp.recipeName || entryOrGrp.displayName);
  if (rId) {
    const byId = savedRecipes.find((r) => normKey(r.id) === rId);
    if (byId) return byId;
  }
  if (rName) {
    const byName = savedRecipes.find((r) => normKey(r.name) === rName);
    if (byName) return byName;
  }
  return null;
}

function entryMatchesFinderQuery(entry, rawQuery) {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q || !entry) return false;

  if (String(entry.foodName || "").toLowerCase().includes(q)) return true;
  if (String(entry.recipeName || "").toLowerCase().includes(q)) return true;

  // Only check THIS specific entry's own custom meal (not unrelated custom meals)
  const ownRecipe = resolveRecipeForEntryOrGroup(entry);
  if (ownRecipe && recipeMatchesFinderQuery(ownRecipe, q)) {
    return true;
  }

  return false;
}

function groupMatchesFinderQuery(grp, rawQuery) {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q || !grp) return false;
  if (String(grp.displayName || "").toLowerCase().includes(q)) return true;

  if (grp.kind === "meal") {
    const ownRecipe = resolveRecipeForEntryOrGroup({
      recipeId: grp.recipeId,
      recipeName: grp.recipeName || grp.displayName
    });
    if (ownRecipe && recipeMatchesFinderQuery(ownRecipe, q)) {
      return true;
    }
  }

  return Array.isArray(grp.items) && grp.items.some((it) => entryMatchesFinderQuery(it, q));
}

function syncMealPlanFinderHighlights() {
  const inputEl = document.getElementById("mealPlanFinderInput");
  if (inputEl && inputEl.value !== mealPlanFinderQuery) {
    mealPlanFinderQuery = inputEl.value;
  }
  const q = String(mealPlanFinderQuery || "").trim().toLowerCase();
  const clearBtn = document.getElementById("clearMealPlanFinderBtn");
  const countEl = document.getElementById("mealPlanFinderCount");
  if (clearBtn) clearBtn.classList.toggle("hidden", !q);

  const boardEl = document.getElementById("mealPlanBoard");
  let matchCount = 0;

  if (boardEl) {
    boardEl.querySelectorAll(".meal-entry-chip").forEach((chip) => {
      let matched = false;
      if (q) {
        const grpKey = chip.dataset.mealGrpKey;
        const entryId = chip.dataset.entryId;
        if (grpKey) {
          const grpItems = mealEntries.filter((e) => {
            const k = e.recipeBatchId || `${e.recipeName}::${e.week}::${e.day}::${e.period}`;
            return k === grpKey;
          });
          const first = grpItems[0];
          const syntheticGrp = {
            kind: "meal",
            key: grpKey,
            displayName: first?.recipeName || "",
            recipeName: first?.recipeName || "",
            recipeId: first?.recipeId || "",
            items: grpItems
          };
          matched = groupMatchesFinderQuery(syntheticGrp, q);
        } else if (entryId) {
          const it = mealEntries.find((e) => e.id === entryId);
          matched = entryMatchesFinderQuery(it, q);
        }
      }
      chip.classList.toggle("meal-finder-match", matched);
      if (matched) matchCount += 1;
    });
  }

  document.querySelectorAll("#savedRecipesList .saved-recipe-card").forEach((card) => {
    const recId = card.dataset.recipeId;
    const rec = savedRecipes.find((r) => r.id === recId);
    const matched = q ? recipeMatchesFinderQuery(rec, q) : false;
    card.classList.toggle("meal-finder-match", matched);
  });

  if (countEl) {
    if (!q) {
      countEl.textContent = "";
    } else {
      countEl.textContent = `${matchCount} match${matchCount === 1 ? "" : "es"}`;
    }
  }
}

function bindMealPlanFinderEvents() {
  const inp = document.getElementById("mealPlanFinderInput");
  if (inp && !inp.dataset.finderBound) {
    inp.dataset.finderBound = "1";
    const handleFinderChange = (e) => {
      mealPlanFinderQuery = e.target.value || "";
      syncMealPlanFinderHighlights();
    };
    inp.addEventListener("input", handleFinderChange);
    inp.addEventListener("change", handleFinderChange);
    inp.addEventListener("keyup", handleFinderChange);
  }

  const clearBtn = document.getElementById("clearMealPlanFinderBtn");
  if (clearBtn && !clearBtn.dataset.finderBound) {
    clearBtn.dataset.finderBound = "1";
    clearBtn.addEventListener("click", () => {
      mealPlanFinderQuery = "";
      const targetInp = document.getElementById("mealPlanFinderInput");
      if (targetInp) {
        targetInp.value = "";
        targetInp.focus();
      }
      syncMealPlanFinderHighlights();
    });
  }
}

function renderMealPlan() {
  bindResyncSavedMealsButton();
  bindMealPlanFinderEvents();
  renderSavedRecipesUI();

  const boardEl = document.getElementById("mealPlanBoard");
  if (!boardEl) return;

  syncMealWeekFilterButtons();
  boardEl.classList.toggle("single-week-view", activeMealWeekFilter > 0);

  const visibleWeeks = activeMealWeekFilter > 0 ? [activeMealWeekFilter] : MEAL_WEEKS;

  // Combined dropdown: saved meals + individual foods sorted alphabetically in separate groups
  const sortedRecipes = [...savedRecipes].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
  );
  const sortedFoods = [...foods].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
  );

  const recipeOptionsHtml = sortedRecipes.map((r) => {
    const ingSummary = r.ingredients.map((i) => `${formatMetricVal(i.units)}× ${i.foodName}`).join(", ");
    return `<option value="meal:${escapeHtml(r.id)}">Meal: ${escapeHtml(r.name)} (${escapeHtml(ingSummary)})</option>`;
  }).join("");

  const foodOptionsHtml = sortedFoods.map((f) => {
    const qBadge = f.qtyLabel ? ` (${f.qtyLabel})` : "";
    return `<option value="${escapeHtml(f.name)}">${escapeHtml(f.name + qBadge)}</option>`;
  }).join("");

  const placeholderOptionHtml = (recipeOptionsHtml || foodOptionsHtml)
    ? `<option value="" selected>Select food or meal...</option>`
    : `<option value="" selected>No foods or meals yet</option>`;

  const combinedOptionsHtml = (recipeOptionsHtml || foodOptionsHtml)
    ? `${placeholderOptionHtml}${recipeOptionsHtml ? `<optgroup label="Saved Meals">${recipeOptionsHtml}</optgroup>` : ""}${foodOptionsHtml ? `<optgroup label="Foods">${foodOptionsHtml}</optgroup>` : ""}`
    : placeholderOptionHtml;

  boardEl.innerHTML = visibleWeeks.map((weekNum) => {
    const weekEntries = mealEntries.filter((e) => e.week === weekNum);
    const daysHtml = MEAL_DAYS.map((dayName) => {
      const dayItems = mealEntries.filter((e) => e.week === weekNum && e.day === dayName);
      const periodsHtml = MEAL_PERIODS.map((periodName) => {
        const slotItems = dayItems.filter((e) => e.period === periodName);
        const groupedItems = groupSlotEntriesForDisplay(slotItems);

        const chipsHtml = groupedItems.map((grp) => {
          if (grp.kind === "meal") {
            const firstItem = grp.items[0];
            const isEditingMult = editingMealEntryId === grp.key;
            const isMoving = movingMealEntryId === grp.key;
            const ingSummary = grp.items.map((it) => {
              const liveQty = findFoodByName(it.foodName) ? formatMealQuantityText(it.foodName, it.units) : (it.qtyLabel || formatMealQuantityText(it.foodName, it.units));
              return `${it.foodName} (${liveQty})`;
            }).join(", ");

            const qtyControlHtml = isEditingMult
              ? `<input type="number" class="meal-qty-inline-input" data-edit-meal-mult-key="${escapeHtml(grp.key)}" min="0.05" step="0.05" value="${escapeHtml(String(grp.mult))}" aria-label="Edit meal multiplier" />`
              : `<button type="button" class="meal-qty-edit-btn" data-start-edit-meal-mult="${escapeHtml(grp.key)}" title="Click to edit meal multiplier">${escapeHtml(formatMetricVal(grp.mult))}× meal</button>`;

            const movePickerHtml = isMoving
              ? `
                <div class="meal-move-bar" data-move-bar-id="${escapeHtml(grp.key)}">
                  <select class="meal-move-week">
                    ${MEAL_WEEKS.map((w) => `<option value="${w}" ${w === weekNum ? "selected" : ""}>W${w}</option>`).join("")}
                  </select>
                  <select class="meal-move-day">
                    ${MEAL_DAYS.map((d) => `<option value="${escapeHtml(d)}" ${d === dayName ? "selected" : ""}>${escapeHtml(d.slice(0, 3))}</option>`).join("")}
                  </select>
                  <select class="meal-move-period">
                    ${MEAL_PERIODS.map((p) => `<option value="${escapeHtml(p)}" ${p === periodName ? "selected" : ""}>${escapeHtml(p)}</option>`).join("")}
                  </select>
                  <button type="button" class="btn btn-sm btn-secondary meal-confirm-move" data-move-mode="move" data-group-key="${escapeHtml(grp.key)}">Move</button>
                  <button type="button" class="btn btn-sm btn-ghost meal-confirm-move" data-move-mode="copy" data-group-key="${escapeHtml(grp.key)}">Copy</button>
                </div>
              `
              : "";

            const isMealGrpMatch = groupMatchesFinderQuery(grp, mealPlanFinderQuery);
            return `
              <div class="meal-entry-chip${isMealGrpMatch ? " meal-finder-match" : ""}" data-meal-grp-key="${escapeHtml(grp.key)}">
                <div class="meal-entry-main">
                  <span class="meal-entry-name" title="${escapeHtml(grp.displayName)}">${escapeHtml(grp.displayName)}</span>
                  <span class="meal-entry-sub" title="${escapeHtml(ingSummary)}">${escapeHtml(ingSummary)}</span>
                  ${qtyControlHtml}
                  ${movePickerHtml}
                </div>
                <div class="meal-entry-actions">
                  <button type="button" class="meal-action-btn" data-toggle-move="${escapeHtml(grp.key)}" title="Move or copy meal">⇄</button>
                  <button type="button" class="meal-remove-btn" data-remove-meal-group="${escapeHtml(grp.key)}" data-fallback-id="${escapeHtml(firstItem?.id || "")}" title="Remove meal">✕</button>
                </div>
              </div>
            `;
          }

          const item = grp.items[0];
          const displayQty = findFoodByName(item.foodName) ? formatMealQuantityText(item.foodName, item.units) : (item.qtyLabel || formatMealQuantityText(item.foodName, item.units));
          const isEditingQty = editingMealEntryId === item.id;
          const isMoving = movingMealEntryId === item.id;

          const qtyControlHtml = isEditingQty
            ? `<input type="number" class="meal-qty-inline-input" data-edit-qty-id="${escapeHtml(item.id)}" min="0.05" step="0.05" value="${escapeHtml(String(item.units))}" aria-label="Edit units" />`
            : `<button type="button" class="meal-qty-edit-btn" data-start-edit-qty="${escapeHtml(item.id)}" title="Click to edit quantity">${escapeHtml(displayQty)}</button>`;

          const movePickerHtml = isMoving
            ? `
              <div class="meal-move-bar" data-move-bar-id="${escapeHtml(item.id)}">
                <select class="meal-move-week">
                  ${MEAL_WEEKS.map((w) => `<option value="${w}" ${w === item.week ? "selected" : ""}>W${w}</option>`).join("")}
                </select>
                <select class="meal-move-day">
                  ${MEAL_DAYS.map((d) => `<option value="${escapeHtml(d)}" ${d === item.day ? "selected" : ""}>${escapeHtml(d.slice(0, 3))}</option>`).join("")}
                </select>
                <select class="meal-move-period">
                  ${MEAL_PERIODS.map((p) => `<option value="${escapeHtml(p)}" ${p === item.period ? "selected" : ""}>${escapeHtml(p)}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-sm btn-secondary meal-confirm-move" data-move-mode="move" data-group-key="${escapeHtml(item.id)}">Move</button>
                <button type="button" class="btn btn-sm btn-ghost meal-confirm-move" data-move-mode="copy" data-group-key="${escapeHtml(item.id)}">Copy</button>
              </div>
            `
            : "";

          const isSingleMatch = groupMatchesFinderQuery(grp, mealPlanFinderQuery);
          return `
            <div class="meal-entry-chip${isSingleMatch ? " meal-finder-match" : ""}" data-entry-id="${escapeHtml(item.id)}">
              <div class="meal-entry-main">
                <span class="meal-entry-name" title="${escapeHtml(item.foodName)}">${escapeHtml(item.foodName)}</span>
                ${qtyControlHtml}
                ${movePickerHtml}
              </div>
              <div class="meal-entry-actions">
                <button type="button" class="meal-action-btn" data-toggle-move="${escapeHtml(item.id)}" title="Move or copy entry">⇄</button>
                <button type="button" class="meal-remove-btn" data-remove-meal="${escapeHtml(item.id)}" title="Remove item">✕</button>
              </div>
            </div>
          `;
        }).join("");

        return `
          <div class="meal-period-box">
            <div class="meal-period-head">
              <span class="meal-period-label">${escapeHtml(periodName)}</span>
            </div>
            ${chipsHtml ? `<div class="meal-entries-list">${chipsHtml}</div>` : ""}
            <div class="meal-add-row" data-week="${weekNum}" data-day="${escapeHtml(dayName)}" data-period="${escapeHtml(periodName)}">
              <select class="meal-food-select" aria-label="${escapeHtml(dayName)} ${escapeHtml(periodName)} food or meal">
                ${combinedOptionsHtml}
              </select>
              <input type="number" class="meal-units-input" min="0.05" step="0.05" value="1" aria-label="Quantity units" title="Multiplier / units" />
              <button type="button" class="btn btn-sm btn-primary meal-add-btn">+</button>
            </div>
          </div>
        `;
      }).join("");

      const copyTargets = [];
      for (const w of MEAL_WEEKS) {
        for (const d of MEAL_DAYS) {
          if (w === weekNum && d === dayName) continue;
          copyTargets.push({ w, d, label: `W${w} ${d.slice(0, 3)}` });
        }
      }

      return `
        <section id="meal-day-w${weekNum}-${dayName.toLowerCase()}" data-meal-day="${escapeHtml(dayName)}" data-meal-week="${weekNum}" class="meal-day-card">
          <div class="meal-day-header">
            <h4 class="meal-day-title">${escapeHtml(dayName)}</h4>
            ${dayItems.length > 0 ? `
              <div class="meal-day-actions" data-copy-from-week="${weekNum}" data-copy-from-day="${escapeHtml(dayName)}">
                <select class="meal-mini-select meal-copy-target" aria-label="Copy ${escapeHtml(dayName)} to">
                  ${copyTargets.map((t) => `<option value="${t.w}|${escapeHtml(t.d)}">→ ${escapeHtml(t.label)}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-sm btn-ghost meal-copy-day-btn" title="Copy this day's meals">Copy</button>
              </div>
            ` : ""}
          </div>
          ${periodsHtml}
        </section>
      `;
    }).join("");

    return `
      <section id="meal-week-${weekNum}" class="meal-week-col">
        <div class="meal-week-header">
          <h3>Week ${weekNum}</h3>
          <span class="badge">${weekEntries.length} items</span>
        </div>
        ${daysHtml}
      </section>
    `;
  }).join("");

  // Add single food or saved meal from the unified dropdown
  boardEl.querySelectorAll(".meal-add-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const row = btn.closest(".meal-add-row");
      if (!row) return;
      const sel = row.querySelector(".meal-food-select");
      const inp = row.querySelector(".meal-units-input");
      const rawVal = (sel?.value || "").trim();
      if (!rawVal) return;

      const units = Math.max(0.05, parseFloat(inp?.value) || 1);
      const week = Number(row.dataset.week);
      const day = row.dataset.day;
      const period = row.dataset.period;

      const recipe = findRecipeByValue(rawVal);
      if (recipe) {
        addSavedRecipeToSlot(recipe, week, day, period, units);
      } else {
        mealEntries.push({
          id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          week,
          day,
          period,
          foodName: rawVal,
          units,
          qtyLabel: formatMealQuantityText(rawVal, units)
        });
      }

      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    });
  });

  // Start inline quantity edit for individual food
  boardEl.querySelectorAll("[data-start-edit-qty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingMealEntryId = btn.dataset.startEditQty || null;
      movingMealEntryId = null;
      renderMealPlan();
      const input = boardEl.querySelector(`[data-edit-qty-id="${editingMealEntryId}"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
  });

  // Start inline multiplier edit for grouped meal
  boardEl.querySelectorAll("[data-start-edit-meal-mult]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingMealEntryId = btn.dataset.startEditMealMult || null;
      movingMealEntryId = null;
      renderMealPlan();
      const input = boardEl.querySelector(`[data-edit-meal-mult-key="${editingMealEntryId}"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
  });

  // Commit or cancel inline quantity edit for individual food
  boardEl.querySelectorAll("[data-edit-qty-id]").forEach((inp) => {
    const commitQty = async () => {
      const entry = mealEntries.find((e) => e.id === inp.dataset.editQtyId);
      editingMealEntryId = null;
      if (entry) {
        const nextUnits = Math.max(0.05, parseFloat(inp.value) || entry.units || 1);
        entry.units = nextUnits;
        entry.qtyLabel = formatMealQuantityText(entry.foodName, nextUnits);
      }
      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    };

    inp.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        await commitQty();
      } else if (e.key === "Escape") {
        e.preventDefault();
        editingMealEntryId = null;
        renderMealPlan();
      }
    });
    inp.addEventListener("blur", commitQty);
  });

  // Commit or cancel inline multiplier edit for grouped meal (scales every ingredient)
  boardEl.querySelectorAll("[data-edit-meal-mult-key]").forEach((inp) => {
    const commitMult = async () => {
      const gKey = inp.dataset.editMealMultKey;
      editingMealEntryId = null;
      const matching = mealEntries.filter((e) => (e.recipeBatchId || `${e.recipeName}::${e.week}::${e.day}::${e.period}`) === gKey);
      if (matching.length > 0) {
        const nextMult = Math.max(0.05, parseFloat(inp.value) || matching[0].recipeMult || 1);
        const prevMult = Math.max(0.05, Number(matching[0].recipeMult) || 1);
        const factor = nextMult / prevMult;
        matching.forEach((m) => {
          const baseUnits = Math.max(0.05, (Number(m.units) || 1) * factor);
          m.units = baseUnits;
          m.qtyLabel = formatMealQuantityText(m.foodName, baseUnits);
          m.recipeMult = nextMult;
        });
      }
      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    };

    inp.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        await commitMult();
      } else if (e.key === "Escape") {
        e.preventDefault();
        editingMealEntryId = null;
        renderMealPlan();
      }
    });
    inp.addEventListener("blur", commitMult);
  });

  // Toggle move/copy picker
  boardEl.querySelectorAll("[data-toggle-move]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.toggleMove || null;
      movingMealEntryId = movingMealEntryId === id ? null : id;
      editingMealEntryId = null;
      renderMealPlan();
    });
  });

  // Execute move or copy for single food or grouped meal
  boardEl.querySelectorAll(".meal-confirm-move").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const gKey = btn.dataset.groupKey;
      const mode = btn.dataset.moveMode;
      const bar = btn.closest(".meal-move-bar");
      if (!gKey || !bar) return;

      const targetWeek = Number(bar.querySelector(".meal-move-week")?.value) || 1;
      const targetDay = bar.querySelector(".meal-move-day")?.value || "Monday";
      const targetPeriod = bar.querySelector(".meal-move-period")?.value || "Lunch";

      const batchMatches = mealEntries.filter((e) => (e.recipeBatchId || `${e.recipeName}::${e.week}::${e.day}::${e.period}`) === gKey);
      const targets = batchMatches.length > 0 ? batchMatches : mealEntries.filter((e) => e.id === gKey);
      if (!targets.length) return;

      if (mode === "move") {
        targets.forEach((entry) => {
          entry.week = targetWeek;
          entry.day = targetDay;
          entry.period = targetPeriod;
        });
      } else {
        const newBatchId = `meal-batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        targets.forEach((entry, i) => {
          mealEntries.push({
            id: `mp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            week: targetWeek,
            day: targetDay,
            period: targetPeriod,
            foodName: entry.foodName,
            units: entry.units,
            qtyLabel: entry.qtyLabel || formatMealQuantityText(entry.foodName, entry.units),
            recipeId: entry.recipeId || "",
            recipeName: entry.recipeName || "",
            recipeBatchId: entry.recipeName ? newBatchId : "",
            recipeMult: entry.recipeMult || 1
          });
        });
      }

      movingMealEntryId = null;
      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    });
  });

  // Copy entire day's meals
  boardEl.querySelectorAll(".meal-copy-day-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const box = btn.closest(".meal-day-actions");
      if (!box) return;
      const fromWeek = Number(box.dataset.copyFromWeek);
      const fromDay = box.dataset.copyFromDay;
      const targetVal = box.querySelector(".meal-copy-target")?.value || "";
      const [toWeekStr, toDay] = targetVal.split("|");
      const toWeek = Number(toWeekStr);
      if (!toWeek || !toDay) return;

      const sourceItems = mealEntries.filter((e) => e.week === fromWeek && e.day === fromDay);
      if (!sourceItems.length) return;

      const batchRemap = new Map();
      sourceItems.forEach((src, i) => {
        let nextBatch = "";
        if (src.recipeBatchId) {
          if (!batchRemap.has(src.recipeBatchId)) {
            batchRemap.set(src.recipeBatchId, `meal-batch-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`);
          }
          nextBatch = batchRemap.get(src.recipeBatchId);
        }
        mealEntries.push({
          id: `mp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          week: toWeek,
          day: toDay,
          period: src.period,
          foodName: src.foodName,
          units: src.units,
          qtyLabel: src.qtyLabel || formatMealQuantityText(src.foodName, src.units),
          recipeId: src.recipeId || "",
          recipeName: src.recipeName || "",
          recipeBatchId: nextBatch,
          recipeMult: src.recipeMult || 1
        });
      });

      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    });
  });

  // Remove grouped meal entry
  boardEl.querySelectorAll("[data-remove-meal-group]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const gKey = btn.dataset.removeMealGroup;
      const fallbackId = btn.dataset.fallbackId;
      mealEntries = mealEntries.filter((e) => {
        const itemGKey = e.recipeBatchId || `${e.recipeName}::${e.week}::${e.day}::${e.period}`;
        return itemGKey !== gKey && e.id !== fallbackId;
      });
      if (editingMealEntryId === gKey) editingMealEntryId = null;
      if (movingMealEntryId === gKey) movingMealEntryId = null;
      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    });
  });

  // Remove single food entry
  boardEl.querySelectorAll("[data-remove-meal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.removeMeal;
      mealEntries = mealEntries.filter((e) => e.id !== id);
      if (editingMealEntryId === id) editingMealEntryId = null;
      if (movingMealEntryId === id) movingMealEntryId = null;
      recalculateMonthlyMetricsForAllFoods();
      renderApp();
      await persistMealPlanToSheet();
    });
  });
}

document.querySelectorAll(".meal-week-filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMealWeekFilter = Number(btn.dataset.weekFilter) || 0;
    renderMealPlan();
  });
});

document.getElementById("reloadMealPlanBtn")?.addEventListener("click", () => {
  if (accessToken) {
    fetchMealPlanData();
    fetchRecipesFromSheet();
  } else {
    renderMealPlan();
  }

  syncMealPlanFinderHighlights();
});

const MEAL_BACKUPS_STORAGE_KEY = "fht_meal_plan_backups_v1";

function buildMealPlanBackupPayload(reason = "manual") {
  return {
    app: "Food Health Tracker",
    version: 1,
    reason,
    exportedAt: new Date().toISOString(),
    entriesCount: mealEntries.length,
    mealEntries: mealEntries.map((e) => ({
      id: e.id,
      week: e.week,
      day: e.day,
      period: e.period,
      foodName: e.foodName,
      units: e.units,
      mealName: e.mealName || ""
    })),
    savedRecipes: savedRecipes.map((r) => ({
      id: r.id,
      name: r.name,
      notes: r.notes || "",
      ingredients: Array.isArray(r.ingredients)
        ? r.ingredients.map((i) => ({ foodName: i.foodName, units: i.units }))
        : []
    }))
  };
}

function loadMealSnapshots() {
  try {
    const raw = JSON.parse(localStorage.getItem(MEAL_BACKUPS_STORAGE_KEY));
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function saveMealSnapshot(reason = "auto-before-clear") {
  if (!mealEntries.length) return null;
  const payload = buildMealPlanBackupPayload(reason);
  const snapshots = loadMealSnapshots();
  snapshots.unshift(payload);
  const trimmed = snapshots.slice(0, 10);
  try {
    localStorage.setItem(MEAL_BACKUPS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (_) {}
  return payload;
}

function downloadMealPlanJson(reason = "backup") {
  const payload = buildMealPlanBackupPayload(reason);
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const link = document.createElement("a");
  link.href = url;
  link.download = `meal-plan-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function applyRestoredMealPlanPayload(payload, statusTargetId = "mealBackupStatusMsg") {
  if (!payload || !Array.isArray(payload.mealEntries)) {
    setText(statusTargetId, "Invalid backup file: missing mealEntries array.");
    return;
  }

  const normalizedEntries = payload.mealEntries
    .filter((e) => e && e.foodName && MEAL_WEEKS.includes(Number(e.week)) && MEAL_DAYS.includes(String(e.day)) && MEAL_PERIODS.includes(String(e.period)))
    .map((e, idx) => ({
      id: String(e.id || `restored-${Date.now()}-${idx}`),
      week: Number(e.week),
      day: String(e.day),
      period: String(e.period),
      foodName: String(e.foodName),
      units: Math.max(0.05, Number(e.units) || 1),
      mealName: String(e.mealName || "")
    }));

  mealEntries = normalizedEntries;
  if (Array.isArray(payload.savedRecipes)) {
    savedRecipes = payload.savedRecipes.map((r, rIdx) => ({
      id: String(r.id || `recipe-${Date.now()}-${rIdx}`),
      name: String(r.name || "Untitled Meal"),
      notes: String(r.notes || ""),
      ingredients: Array.isArray(r.ingredients)
        ? r.ingredients.filter((i) => i && i.foodName).map((i) => ({
            foodName: String(i.foodName),
            units: Math.max(0.05, Number(i.units) || 1)
          }))
        : []
    }));
    saveRecipesToStorage();
  }

  editingMealEntryId = null;
  movingMealEntryId = null;
  recalculateMonthlyMetricsForAllFoods();
  renderApp();
  setText(statusTargetId, `Restored ${mealEntries.length} meal entry/entries.`);
  await persistMealPlanToSheet();
}

function renderMealSnapshotsUI() {
  const container = document.getElementById("mealSnapshotsList");
  if (!container) return;
  const snapshots = loadMealSnapshots();
  if (!snapshots.length) {
    container.innerHTML = `<p class="hint" style="margin:0;">No browser snapshots saved yet.</p>`;
    return;
  }

  container.innerHTML = snapshots.map((snap, idx) => {
    const dt = snap.exportedAt ? new Date(snap.exportedAt).toLocaleString() : "Saved snapshot";
    const count = Array.isArray(snap.mealEntries) ? snap.mealEntries.length : (snap.entriesCount || 0);
    const reasonLabel = snap.reason === "auto-before-clear" ? "Auto-saved before clear" : "Snapshot";
    return `
      <div class="meal-snapshot-item">
        <div class="meal-snapshot-meta">
          <span class="meal-snapshot-date">${escapeHtml(dt)}</span>
          <span class="meal-snapshot-sub">${escapeHtml(reasonLabel)} · ${count} entry/entries</span>
        </div>
        <button type="button" class="btn btn-sm btn-secondary restore-snapshot-btn" data-snap-idx="${idx}">Restore</button>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".restore-snapshot-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.snapIdx);
      const list = loadMealSnapshots();
      if (!list[idx]) return;
      await applyRestoredMealPlanPayload(list[idx]);
      renderMealSnapshotsUI();
    });
  });
}

document.getElementById("clearMonthPlanBtn")?.addEventListener("click", () => {
  if (!mealEntries.length) return;
  saveMealSnapshot("auto-before-clear");
  setText("clearPlanSummaryText", `This will remove ${mealEntries.length} scheduled meal entry/entries across Weeks 1–4. A browser snapshot was saved automatically.`);
  document.getElementById("clearPlanConfirmModal")?.classList.remove("hidden");
});

document.getElementById("downloadBackupBeforeClearBtn")?.addEventListener("click", () => {
  downloadMealPlanJson("before-clear");
});

document.getElementById("cancelClearPlanBtn")?.addEventListener("click", () => {
  document.getElementById("clearPlanConfirmModal")?.classList.add("hidden");
});

document.getElementById("closeClearPlanModalBtn")?.addEventListener("click", () => {
  document.getElementById("clearPlanConfirmModal")?.classList.add("hidden");
});

document.getElementById("confirmClearPlanBtn")?.addEventListener("click", async () => {
  document.getElementById("clearPlanConfirmModal")?.classList.add("hidden");
  mealEntries = [];
  editingMealEntryId = null;
  movingMealEntryId = null;
  recalculateMonthlyMetricsForAllFoods();
  renderApp();
  await persistMealPlanToSheet();
});

document.getElementById("mealBackupModalBtn")?.addEventListener("click", () => {
  setText("mealBackupStatusMsg", "");
  renderMealSnapshotsUI();
  document.getElementById("mealBackupModal")?.classList.remove("hidden");
});

document.getElementById("closeMealBackupModalBtn")?.addEventListener("click", () => {
  document.getElementById("mealBackupModal")?.classList.add("hidden");
});

document.getElementById("exportMealPlanJsonBtn")?.addEventListener("click", () => {
  downloadMealPlanJson("manual-export");
  setText("mealBackupStatusMsg", "JSON backup downloaded.");
});

document.getElementById("importMealPlanJsonInput")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    await applyRestoredMealPlanPayload(parsed);
    renderMealSnapshotsUI();
  } catch (err) {
    setText("mealBackupStatusMsg", `Could not load JSON file: ${err?.message || "Invalid JSON"}`);
  } finally {
    e.target.value = "";
  }
});

function jumpToMealDay(dayName) {
  if (!dayName) return;
  const boardEl = document.getElementById("mealPlanBoard");
  if (!boardEl) return;

  const cards = Array.from(boardEl.querySelectorAll(`.meal-day-card[data-meal-day="${dayName}"]`));
  if (!cards.length) return;

  let targetCard = cards[0];
  if (cards.length > 1) {
    const measured = cards.map((el) => ({
      el,
      height: el.getBoundingClientRect().height || el.offsetHeight || 0
    }));
    const heights = measured.map((m) => m.height);
    const minH = Math.min(...heights);
    const maxH = Math.max(...heights);

    // If days are unbalanced across weeks (diff > 2px), go to the day card with the largest height
    if (maxH - minH > 2) {
      let tallest = measured[0];
      for (const item of measured) {
        if (item.height > tallest.height) {
          tallest = item;
        }
      }
      targetCard = tallest.el;
    } else if (activeMealWeekFilter > 0) {
      const activeMatch = cards.find((el) => Number(el.dataset.mealWeek) === activeMealWeekFilter);
      if (activeMatch) targetCard = activeMatch;
    }
  }

  targetCard.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "center" });
  targetCard.classList.remove("meal-day-jump-highlight");
  void targetCard.offsetWidth;
  targetCard.classList.add("meal-day-jump-highlight");
  window.setTimeout(() => {
    targetCard.classList.remove("meal-day-jump-highlight");
  }, 1300);
}

document.querySelectorAll("[data-jump-day]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dayName = btn.dataset.jumpDay || "";
    jumpToMealDay(dayName);
  });
});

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
      clearPersistedAccessToken();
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
      const parsedLookup = parseLookupSheet(lookupJson.values);
      lookupByName = parsedLookup.map;
      lookupRowIndexByKey = parsedLookup.rowIndexMap;
      lookupHeaders = parsedLookup.headers;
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
    price: headers.findIndex((h) => h === "price" || h.includes("price") || h.includes("euro") || h.includes("€")),
    ratio: headers.findIndex((h) => h === "monthly ratio" || h === "ratio" || h.includes("frequency") || h.includes("freq")),
    monthlyQty: headers.findIndex((h) => h === "monthly quantity" || h.includes("monthly quantity") || h === "weekly quantity" || h.includes("weekly quantity")),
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
      const sheetRatio = headerMap.ratio >= 0 ? (parseNum(row[headerMap.ratio]) ?? 0) : 0;
      const planRatio = getMealPlanMonthlyRatioSum(name);
      const ratio = planRatio !== null ? planRatio : sheetRatio;
      const monthlyGrams = resolveMonthlyGramsFromRow(row, headerMap, grams, ratio, name);
      const price = headerMap.price >= 0 ? (parseNum(row[headerMap.price]) ?? 0) : 0;
      const sheetImpact = headerMap.impact >= 0 ? parseNum(row[headerMap.impact]) : null;
      const impact = planRatio !== null ? computeDietaryImpact(healthScore, monthlyGrams) : (sheetImpact !== null ? sheetImpact : computeDietaryImpact(healthScore, monthlyGrams));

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
        price,
        ratio,
        monthlyGrams,
        impact
      };
    });

  if (selectedFoodName && !foods.some((f) => f.name === selectedFoodName)) {
    selectedFoodName = null;
  }

  refreshMealEntriesQuantityLabels();
  setStatus(`Synced (${foods.length} items) • ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
  renderApp();
  await Promise.all([fetchMealPlanData(), fetchRecipesFromSheet(), prefetchDrivePhotoIndicators()]);
}

async function appendFoodRow(item) {
  if (!accessToken) {
    alert("Please sign in with Google first.");
    return;
  }
  const { sheetId, sheetName } = getSettings();
  const nextRow = foods.length + 2;
  const priceColIdx = headerMap.price >= 0 ? headerMap.price : 11;
  const rowLen = Math.max(11, priceColIdx + 1);
  const row = new Array(rowLen).fill("");

  row[0] = item.name;
  row[1] = item.qtyLabel || `${item.grams}g`;
  row[2] = item.grams;
  row[3] = item.ratio;
  row[4] = `=C${nextRow}*D${nextRow}`;
  row[5] = item.nutri;
  row[6] = item.yuka;
  row[7] = item.off;
  row[8] = item.epi;
  row[9] = `=(IFS(TRIM(UPPER(F${nextRow}))="A",100,TRIM(UPPER(F${nextRow}))="B",75,TRIM(UPPER(F${nextRow}))="C",50,TRIM(UPPER(F${nextRow}))="D",25,TRIM(UPPER(F${nextRow}))="E",0)+G${nextRow}+H${nextRow}+I${nextRow})/4`;
  row[10] = `=(J${nextRow}-50)*(E${nextRow}/100)`;
  row[priceColIdx] = item.price ?? 0;

  const endColLetter = colIndexToLetter(rowLen - 1);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}!A${nextRow}:${endColLetter}${nextRow}?valueInputOption=USER_ENTERED`;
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

function getLookupColIndex(colKey) {
  const matchers = {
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
    satFat: (h) => h.includes("saturated fat") || h === "sat fat",
    carbs: (h) => h.includes("carbohydrate") || h === "carbs",
    sugars: (h) => h.includes("sugar"),
    sodium: (h) => h.includes("sodium")
  };
  const fn = matchers[colKey];
  if (!fn || !Array.isArray(lookupHeaders)) return -1;
  return lookupHeaders.findIndex(fn);
}

async function saveDetailFieldEdit(food, fieldKey, rawValue) {
  const trimmed = String(rawValue ?? "").trim();

  if (NUTRIENT_OR_ENERGY_KEYS.has(fieldKey)) {
    const numVal = trimmed === "" ? 0 : parseNum(trimmed);
    if (numVal === null) {
      setText("detailPhotoStatus", "Enter a valid number.");
      return false;
    }

    const foodKey = normKey(food.name);
    if (!lookupByName[foodKey]) lookupByName[foodKey] = {};
    lookupByName[foodKey][fieldKey] = numVal;

    const lookupRow = lookupRowIndexByKey[foodKey];
    const lookupColIdx = getLookupColIndex(fieldKey);
    if (accessToken && lookupRow && lookupColIdx >= 0) {
      const { sheetId } = getSettings();
      const colLetter = colIndexToLetter(lookupColIdx);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Lookup")}!${colLetter}${lookupRow}?valueInputOption=USER_ENTERED`;
      const res = await fetch(url, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ values: [[numVal]] })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setText("detailPhotoStatus", "Sheet update failed: " + (err.error?.message || "Unknown error"));
        return false;
      }
    }

    setText("detailPhotoStatus", `Saved ${getFieldLabel(fieldKey)}.`);
    renderApp();
    return true;
  }

  let nextVal;
  if (fieldKey === "name") {
    if (!trimmed) {
      setText("detailPhotoStatus", "Product name cannot be empty.");
      return false;
    }
    nextVal = trimmed;
  } else if (fieldKey === "qtyLabel") {
    nextVal = trimmed;
  } else if (fieldKey === "nutri") {
    const grade = trimmed.toUpperCase();
    if (!(grade in NUTRI_MAP)) {
      setText("detailPhotoStatus", "Nutri-Score must be A, B, C, D, or E.");
      return false;
    }
    nextVal = grade;
  } else {
    const parsed = parseNum(trimmed);
    if (parsed === null) {
      setText("detailPhotoStatus", "Enter a valid number.");
      return false;
    }
    nextVal = parsed;
  }

  const prevName = food.name;
  food[fieldKey] = nextVal;

  if (fieldKey === "grams" || fieldKey === "ratio") {
    food.monthlyGrams = getEffectiveMonthlyGrams(food);
  }

  if (fieldKey === "nutri" || fieldKey === "yuka" || fieldKey === "off" || fieldKey === "epi") {
    food.healthScore = computeHealthScore(food.nutri, food.yuka, food.off, food.epi);
  }

  if (["nutri", "yuka", "off", "epi", "grams", "ratio"].includes(fieldKey)) {
    food.impact = computeDietaryImpact(food.healthScore, getEffectiveMonthlyGrams(food));
  }

  if (fieldKey === "name" && prevName !== nextVal) {
    const oldKey = normKey(prevName);
    const newKey = normKey(nextVal);
    if (lookupByName[oldKey] && !lookupByName[newKey]) {
      lookupByName[newKey] = lookupByName[oldKey];
      delete lookupByName[oldKey];
    }
    if (lookupRowIndexByKey[oldKey] && !lookupRowIndexByKey[newKey]) {
      lookupRowIndexByKey[newKey] = lookupRowIndexByKey[oldKey];
      delete lookupRowIndexByKey[oldKey];
    }
    if (productPhotos[oldKey] && !productPhotos[newKey]) {
      productPhotos[newKey] = productPhotos[oldKey];
      delete productPhotos[oldKey];
      saveProductPhotos();
    }
    if (selectedFoodName === prevName) {
      selectedFoodName = nextVal;
    }
  }

  if (accessToken && food.rowNumber) {
    const { sheetId, sheetName } = getSettings();
    const r = food.rowNumber;
    const colMap = {
      name: headerMap.name >= 0 ? headerMap.name : 0,
      qtyLabel: headerMap.qtyLabel >= 0 ? headerMap.qtyLabel : 1,
      grams: headerMap.grams >= 0 ? headerMap.grams : 2,
      price: headerMap.price >= 0 ? headerMap.price : -1,
      ratio: headerMap.ratio >= 0 ? headerMap.ratio : 3,
      nutri: headerMap.nutri >= 0 ? headerMap.nutri : 5,
      yuka: headerMap.yuka >= 0 ? headerMap.yuka : 6,
      off: headerMap.off >= 0 ? headerMap.off : 7,
      epi: headerMap.epi >= 0 ? headerMap.epi : 8
    };
    const targetIdx = colMap[fieldKey];
    if (targetIdx !== undefined && targetIdx >= 0) {
      const colLetter = colIndexToLetter(targetIdx);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(sheetName)}!${colLetter}${r}?valueInputOption=USER_ENTERED`;
      const res = await fetch(url, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ values: [[nextVal]] })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setText("detailPhotoStatus", "Sheet update failed: " + (err.error?.message || "Unknown error"));
        return false;
      }
    }
  }

  let mealPlanNeedsSync = false;
  if (fieldKey === "name" && prevName !== nextVal) {
    for (const entry of mealEntries) {
      if (normKey(entry.foodName) === normKey(prevName)) {
        entry.foodName = nextVal;
        entry.qtyLabel = formatMealQuantityText(nextVal, entry.units);
        mealPlanNeedsSync = true;
      }
    }
    for (const rec of savedRecipes) {
      if (Array.isArray(rec.ingredients)) {
        rec.ingredients.forEach((ing) => {
          if (normKey(ing.foodName) === normKey(prevName)) {
            ing.foodName = nextVal;
          }
        });
      }
    }
    saveRecipesToLocal();
  } else if (fieldKey === "qtyLabel" || fieldKey === "grams") {
    mealPlanNeedsSync = refreshMealEntriesQuantityLabels(food.name);
  }

  setText("detailPhotoStatus", `Saved ${getFieldLabel(fieldKey)} (press Enter on any value to edit).`);
  renderApp();
  if (mealPlanNeedsSync) {
    await persistMealPlanToSheet();
  }
  return true;
}

// --- Nutrient, Energy & Dashboard Indicators Computation ---
function computeBreakdowns(foodList, lookupMap) {
  const monthlyTotals = {};
  for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
    monthlyTotals[col.key] = 0;
  }

  let totalMonthlyGrams = 0;
  let weightedHealthSum = 0;

  for (const f of foodList || []) {
    const mGrams = getEffectiveMonthlyGrams(f);
    if (mGrams <= 0) continue;

    totalMonthlyGrams += mGrams;
    const hScore = Number(f.healthScore);
    if (Number.isFinite(hScore)) {
      weightedHealthSum += hScore * mGrams;
    }

    const lookup = lookupMap?.[normKey(f.name)];
    if (!lookup) continue;

    for (const col of [...NUTRIENT_COLUMNS, ...ENERGY_COLUMNS]) {
      const per100g = lookup[col.key];
      if (typeof per100g === "number" && Number.isFinite(per100g)) {
        monthlyTotals[col.key] += (per100g * mGrams) / 100;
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

  const coverageItems = MONTHLY_NUTRIENT_TARGETS.map(({ key, target }) => {
    const total = monthlyTotals[key] || 0;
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

  const guardrailItems = MONTHLY_GUARDRAIL_LIMITS.map(({ key, limit }) => {
    const total = monthlyTotals[key] || 0;
    const adherence = total <= 0 ? 0 : 100 * Math.min(1, limit / total);
    return {
      key,
      label: guardrailLabels[key] || key,
      total,
      limit,
      adherence
    };
  });

  const foodQualityScore = totalMonthlyGrams > 0 ? weightedHealthSum / totalMonthlyGrams : null;

  const positiveCapped = coverageItems
    .map((c) => Math.max(1e-6, c.cappedRatio))
    .filter((v) => Number.isFinite(v));
  const geoMean = positiveCapped.length > 0
    ? Math.exp(positiveCapped.reduce((acc, v) => acc + Math.log(v), 0) / positiveCapped.length)
    : 0;
  const nutrientCompleteness = totalMonthlyGrams > 0 ? geoMean * 100 : 0;

  const guardrailScore = guardrailItems.length > 0
    ? guardrailItems.reduce((acc, g) => acc + g.adherence, 0) / guardrailItems.length
    : null;

  const servingsPerDay = totalMonthlyGrams > 0
    ? totalMonthlyGrams / SERVING_GRAMS_PER_DAY_DIVISOR
    : 0;

  const overallHealthScore =
    foodQualityScore !== null && guardrailScore !== null
      ? 0.25 * foodQualityScore + 0.40 * nutrientCompleteness + 0.35 * guardrailScore
      : null;

  return {
    totalMonthlyGrams,
    monthlyTotals,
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

function getBandColorClass(rawValue, options = {}) {
  const v = Number(rawValue);
  if (!Number.isFinite(v)) return "";
  if (v < 50) return "band-purple";
  if (v < 75) return "band-red";
  if (options.guardrail) {
    if (v < 90) return "band-blue";
    return "band-green";
  }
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

let selectedContributorMetricKey = null;

const METRIC_UNIT_LABELS = {
  fiber: "g",
  protein: "g",
  potassium: "mg",
  magnesium: "mg",
  calcium: "mg",
  iron: "mg",
  vitC: "mg",
  vitA: "mcg",
  vitB12: "mcg",
  calories: "kcal",
  totalFat: "g",
  satFat: "g",
  carbs: "g",
  sugars: "g",
  sodium: "mg"
};

const METRIC_DISPLAY_NAMES = {
  fiber: "Fiber",
  protein: "Protein",
  potassium: "Potassium",
  magnesium: "Magnesium",
  calcium: "Calcium",
  iron: "Iron",
  vitC: "Vitamin C",
  vitA: "Vitamin A",
  vitB12: "Vitamin B12",
  calories: "Calories",
  totalFat: "Total Fat",
  satFat: "Saturated Fat",
  carbs: "Carbohydrates",
  sugars: "Sugars",
  sodium: "Sodium (Salt)"
};

const PIE_SLICE_COLORS = [
  "#16a34a",
  "#0284c7",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#14b8a6",
  "#ec4899",
  "#eab308",
  "#6366f1",
  "#f97316",
  "#64748b"
];

function computeMetricContributors(metricKey) {
  const rows = [];
  let grandTotal = 0;

  for (const f of foods || []) {
    const mGrams = getEffectiveMonthlyGrams(f);
    if (mGrams <= 0) continue;
    const lookup = lookupByName?.[normKey(f.name)];
    const per100g = lookup?.[metricKey];
    if (typeof per100g !== "number" || !Number.isFinite(per100g) || per100g <= 0) continue;

    const amount = (per100g * mGrams) / 100;
    if (amount <= 0) continue;
    grandTotal += amount;
    rows.push({
      name: f.name,
      monthlyGrams: mGrams,
      per100g,
      amount
    });
  }

  rows.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const withPct = rows.map((r) => ({
    ...r,
    pct: grandTotal > 0 ? (r.amount / grandTotal) * 100 : 0
  }));

  return {
    metricKey,
    label: METRIC_DISPLAY_NAMES[metricKey] || metricKey,
    unit: METRIC_UNIT_LABELS[metricKey] || "",
    grandTotal,
    allContributors: withPct,
    top10: withPct.slice(0, 10)
  };
}

function buildContributorPieSvg(top10, grandTotal, unit) {
  if (!top10.length || grandTotal <= 0) {
    return `<p class="hint" style="margin:8px 0;">No monthly intake recorded for this metric yet.</p>`;
  }

  const slices = top10.map((item, idx) => ({
    label: item.name,
    value: item.amount,
    pct: item.pct,
    color: PIE_SLICE_COLORS[idx % (PIE_SLICE_COLORS.length - 1)]
  }));

  const topSum = top10.reduce((acc, item) => acc + item.amount, 0);
  const restAmount = Math.max(0, grandTotal - topSum);
  if (restAmount > 1e-6) {
    slices.push({
      label: "Other foods",
      value: restAmount,
      pct: (restAmount / grandTotal) * 100,
      color: PIE_SLICE_COLORS[PIE_SLICE_COLORS.length - 1]
    });
  }

  const cx = 105;
  const cy = 105;
  const rOuter = 92;
  const rInner = 54;
  let currentAngle = -Math.PI / 2;

  const paths = slices.map((s) => {
    const fraction = Math.min(1, Math.max(0, s.value / grandTotal));
    const sweep = fraction * Math.PI * 2;
    const titleText = `${s.label}: ${s.pct.toFixed(1)}% (${formatMetricVal(s.value)} ${unit})`;

    if (fraction >= 0.9999) {
      return `
        <g>
          <title>${escapeHtml(titleText)}</title>
          <circle cx="${cx}" cy="${cy}" r="${(rOuter + rInner) / 2}" fill="none" stroke="${s.color}" stroke-width="${rOuter - rInner}" />
        </g>
      `;
    }

    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    currentAngle = endAngle;

    const x1Outer = cx + rOuter * Math.cos(startAngle);
    const y1Outer = cy + rOuter * Math.sin(startAngle);
    const x2Outer = cx + rOuter * Math.cos(endAngle);
    const y2Outer = cy + rOuter * Math.sin(endAngle);

    const x1Inner = cx + rInner * Math.cos(endAngle);
    const y1Inner = cy + rInner * Math.sin(endAngle);
    const x2Inner = cx + rInner * Math.cos(startAngle);
    const y2Inner = cy + rInner * Math.sin(startAngle);

    const largeArc = sweep > Math.PI ? 1 : 0;
    const d = [
      `M ${x1Outer.toFixed(2)} ${y1Outer.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2Outer.toFixed(2)} ${y2Outer.toFixed(2)}`,
      `L ${x1Inner.toFixed(2)} ${y1Inner.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x2Inner.toFixed(2)} ${y2Inner.toFixed(2)}`,
      "Z"
    ].join(" ");

    return `
      <g>
        <title>${escapeHtml(titleText)}</title>
        <path d="${d}" fill="${s.color}" stroke="var(--surface)" stroke-width="1.5" />
      </g>
    `;
  }).join("");

  return `
    <svg class="contributor-pie-svg" viewBox="0 0 210 210" role="img" aria-label="Monthly nutrient source share chart">
      ${paths}
      <text x="${cx}" y="${cy - 5}" text-anchor="middle" class="contributor-pie-center-label">4-Wk Total</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="contributor-pie-center-value">${escapeHtml(formatMetricVal(grandTotal))} ${escapeHtml(unit)}</text>
    </svg>
  `;
}

function renderContributorPanel() {
  const layoutEl = document.getElementById("dashboardBreakdownLayout");
  const cardEl = document.getElementById("contributorBreakdownCard");
  if (!layoutEl || !cardEl) return;

  const showCoverage = openDashboardPanels.has("coverage");
  const showGuardrail = openDashboardPanels.has("guardrail");

  if (!showCoverage && !showGuardrail) {
    selectedContributorMetricKey = null;
  } else if (selectedContributorMetricKey) {
    const isNutrient = MONTHLY_NUTRIENT_TARGETS.some((t) => t.key === selectedContributorMetricKey);
    const isGuardrail = MONTHLY_GUARDRAIL_LIMITS.some((g) => g.key === selectedContributorMetricKey);
    if ((isNutrient && !showCoverage) || (isGuardrail && !showGuardrail)) {
      selectedContributorMetricKey = null;
    }
  }

  const hasContributor = Boolean(selectedContributorMetricKey);
  layoutEl.classList.toggle("has-contributor", hasContributor);
  cardEl.classList.toggle("hidden", !hasContributor);

  if (!hasContributor) return;

  const data = computeMetricContributors(selectedContributorMetricKey);
  setText("contributorPanelTitle", `${data.label} Sources`);
  setText(
    "contributorPanelSub",
    data.grandTotal > 0
      ? `Share of 4-week monthly intake (${formatMetricVal(data.grandTotal)} ${data.unit})`
      : "No monthly planned intake for this metric"
  );

  const pieWrap = document.getElementById("contributorPieWrap");
  if (pieWrap) {
    pieWrap.innerHTML = buildContributorPieSvg(data.top10, data.grandTotal, data.unit);
  }

  const listEl = document.getElementById("contributorTopList");
  if (listEl) {
    if (!data.top10.length) {
      listEl.innerHTML = `<p class="hint" style="margin:0;">Schedule foods containing ${escapeHtml(data.label)} in the Meal Plan to see top contributors.</p>`;
    } else {
      listEl.innerHTML = data.top10.map((item, idx) => {
        const color = PIE_SLICE_COLORS[idx % (PIE_SLICE_COLORS.length - 1)];
        return `
          <div class="contributor-row">
            <div class="contributor-row-left">
              <span class="contributor-rank">#${idx + 1}</span>
              <span class="contributor-swatch" style="background:${color};"></span>
              <div class="contributor-name-wrap">
                <div class="contributor-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
                <div class="contributor-grams">${escapeHtml(formatMetricVal(item.monthlyGrams))}g / 4-wk (${escapeHtml(formatMetricVal(item.per100g))} ${escapeHtml(data.unit)}/100g)</div>
              </div>
            </div>
            <div class="contributor-row-right">
              <span class="contributor-pct">${item.pct.toFixed(1)}%</span>
              <span class="contributor-amt">${escapeHtml(formatMetricVal(item.amount))} ${escapeHtml(data.unit)}</span>
            </div>
          </div>
        `;
      }).join("");
    }
  }
}

function renderBreakdownPanels() {
  const layoutEl = document.getElementById("dashboardBreakdownLayout");
  const covPanel = document.getElementById("coverageRatioPanel");
  const grPanel = document.getElementById("guardrailAdherencePanel");
  const covCard = document.getElementById("nutrientKpiCard");
  const grCard = document.getElementById("guardrailKpiCard");

  if (!covPanel || !grPanel) return;

  const showCoverage = openDashboardPanels.has("coverage");
  const showGuardrail = openDashboardPanels.has("guardrail");

  if (layoutEl) {
    layoutEl.classList.toggle("hidden", !showCoverage && !showGuardrail);
  }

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

  if (!showCoverage && !showGuardrail) {
    renderContributorPanel();
    return;
  }

  const { coverageItems, guardrailItems } = computeBreakdowns(foods, lookupByName);

  const covListEl = document.getElementById("coverageRatioList");
  if (covListEl && showCoverage) {
    covListEl.innerHTML = coverageItems.map((item) => {
      const cls = getBandColorClass(item.ratio);
      const isSelected = selectedContributorMetricKey === item.key;
      return `
        <div class="breakdown-item breakdown-item-clickable ${cls}${isSelected ? " is-selected" : ""}" data-contributor-metric="${escapeHtml(item.key)}" role="button" tabindex="0" aria-pressed="${isSelected}">
          <div>
            <div class="breakdown-title">${escapeHtml(item.label)}</div>
            <div class="breakdown-sub">${formatMetricVal(item.total)} / ${formatMetricVal(item.target)} 4-wk</div>
          </div>
          <span class="badge breakdown-metric ${cls}">${item.ratio.toFixed(1)}%</span>
        </div>
      `;
    }).join("");
  }

  const grListEl = document.getElementById("guardrailAdherenceList");
  if (grListEl && showGuardrail) {
    grListEl.innerHTML = guardrailItems.map((item) => {
      const cls = getBandColorClass(item.adherence, { guardrail: true });
      const isSelected = selectedContributorMetricKey === item.key;
      const displayTitle = item.key === "sodium" ? "Sodium (Salt)" : item.label;
      return `
        <div class="breakdown-item breakdown-item-clickable ${cls}${isSelected ? " is-selected" : ""}" data-contributor-metric="${escapeHtml(item.key)}" role="button" tabindex="0" aria-pressed="${isSelected}">
          <div>
            <div class="breakdown-title">${escapeHtml(displayTitle)}</div>
            <div class="breakdown-sub">${formatMetricVal(item.total)} / ${formatMetricVal(item.limit)} limit</div>
          </div>
          <span class="badge breakdown-metric ${cls}">${item.adherence.toFixed(1)}</span>
        </div>
      `;
    }).join("");
  }

  document.querySelectorAll("[data-contributor-metric]").forEach((el) => {
    const activate = () => {
      const key = el.dataset.contributorMetric || null;
      selectedContributorMetricKey = selectedContributorMetricKey === key ? null : key;
      renderBreakdownPanels();
    };
    el.addEventListener("click", activate);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });
  });

  renderContributorPanel();
}

document.getElementById("closeContributorPanelBtn")?.addEventListener("click", () => {
  selectedContributorMetricKey = null;
  renderBreakdownPanels();
});

function toggleDashboardPanel(panelKey) {
  if (openDashboardPanels.has(panelKey)) {
    openDashboardPanels.delete(panelKey);
  } else {
    openDashboardPanels.add(panelKey);
  }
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
    const panelKey =
      btn.dataset.panel ||
      (btn.closest("#coverageRatioPanel") ? "coverage" : btn.closest("#guardrailAdherencePanel") ? "guardrail" : null);
    if (panelKey) {
      openDashboardPanels.delete(panelKey);
    } else {
      openDashboardPanels.clear();
    }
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
  if (field === "monthlyGrams") return getEffectiveMonthlyGrams(food);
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
  if (colKey === "price") {
    return `<td>${escapeHtml(formatEuroVal(food.price ?? 0))}</td>`;
  }
  if (colKey === "ratio") {
    return `<td>${escapeHtml(formatMetricVal(getEffectiveMonthlyRatio(food)))}</td>`;
  }
  if (colKey === "monthlyGrams") {
    return `<td>${escapeHtml(formatMetricVal(getEffectiveMonthlyGrams(food)))}</td>`;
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
  if (!Number.isFinite(val)) return "";

  // Positives: green ONLY when they pass the high threshold; otherwise uncolored
  if (kind === "nutrient") {
    if (val <= 0) return "";
    const goodAt = PER_100G_NUTRIENT_GOOD[key];
    if (goodAt !== undefined && val >= goodAt) return "detail-row-good";
    return "";
  }

  // Negatives: red ONLY when they pass the high limit; otherwise uncolored
  if (kind === "guardrail") {
    if (val <= 0) return "";
    const badAt = PER_100G_GUARDRAIL_BAD[key];
    if (badAt !== undefined && val >= badAt) return "detail-row-bad";
    return "";
  }

  if (key === "healthScore") {
    if (val >= 70) return "detail-row-good";
    if (val < 45) return "detail-row-bad";
    return "";
  }

  if (key === "impact") {
    if (val > 0) return "detail-row-good";
    if (val < 0) return "detail-row-bad";
  }

  return "";
}

// --- Google Drive Photos & Product Detail Panel ---
let resolvedDriveFolderCache = { key: "", id: null };

async function resolveDriveFolderId(rawFolderSetting) {
  const trimmed = String(rawFolderSetting ?? "").trim();
  if (!trimmed || !accessToken) return null;
  if (resolvedDriveFolderCache.key === trimmed && resolvedDriveFolderCache.id) {
    return resolvedDriveFolderCache.id;
  }

  // Extract folder ID from a Google Drive folder URL if pasted
  const urlMatch = trimmed.match(/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/|open\?id=)([a-zA-Z0-9_-]+)/);
  if (urlMatch && urlMatch[1]) {
    resolvedDriveFolderCache = { key: trimmed, id: urlMatch[1] };
    return urlMatch[1];
  }

  // Direct Drive folder ID (no slashes or spaces, 15+ chars)
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed) && !trimmed.includes("/")) {
    resolvedDriveFolderCache = { key: trimmed, id: trimmed };
    return trimmed;
  }

  // Resolve folder path (e.g. "Food Photos/Catalog" or "Food Photos")
  const segments = trimmed.split("/").map((s) => s.trim()).filter(Boolean);
  if (!segments.length) return null;

  let parentId = "root";
  for (const seg of segments) {
    const escaped = seg.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = encodeURIComponent(
      `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and '${parentId}' in parents and trashed = false`
    );
    const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    if (Array.isArray(searchData.files) && searchData.files.length > 0) {
      parentId = searchData.files[0].id;
    } else {
      // Create missing subfolder inside parentId
      const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: seg,
          mimeType: "application/vnd.google-apps.folder",
          parents: [parentId]
        })
      });
      if (!createRes.ok) return null;
      const created = await createRes.json();
      if (!created.id) return null;
      parentId = created.id;
    }
  }

  resolvedDriveFolderCache = { key: trimmed, id: parentId };
  return parentId;
}

function extractDriveFileIdFromUrl(url) {
  const s = String(url ?? "");
  const m = s.match(/(?:lh3\.googleusercontent\.com\/d\/|drive\.google\.com\/file\/d\/|[?&]id=)([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

async function trashDriveFileIfPossible(fileId) {
  if (!fileId || !accessToken) return false;
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ trashed: true })
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

function stripImageExtension(filename) {
  return String(filename || "").replace(/\.[a-z0-9]{2,5}$/i, "");
}

function normalizePhotoMatchKey(val) {
  // Strip trailing timestamp/id suffix if present (e.g. "praso-1700000000000" -> "praso"), while keeping exact plain names ("praso")
  const base = normKey(stripImageExtension(val)).replace(/[-_]?\d{6,}$/, "");
  return base.replace(/[^a-z0-9]+/g, "");
}

function fileMatchesFoodName(fileName, productName) {
  const cleanFile = stripImageExtension(fileName);
  if (!cleanFile || !productName) return false;

  // Exact or case/whitespace/punctuation/accent-insensitive match (e.g. "Praso.jpg" -> "Praso")
  if (normKey(cleanFile) === normKey(productName)) return true;
  if (slugifyFoodName(cleanFile) === slugifyFoodName(productName)) return true;

  const targetCompact = normalizePhotoMatchKey(productName);
  const fileCompact = normalizePhotoMatchKey(cleanFile);
  if (targetCompact && fileCompact && fileCompact === targetCompact) return true;

  // Also allow app-uploaded format `<slug>-<digits>`
  const slug = slugifyFoodName(productName);
  const fileSlug = slugifyFoodName(cleanFile);
  if (slug && fileSlug && fileSlug.startsWith(slug + "-")) return true;

  return false;
}

const driveBlobUrlCache = {};

async function fetchDrivePhotoBlobUrl(fileId) {
  if (!fileId || !accessToken) return "";
  if (driveBlobUrlCache[fileId]) return driveBlobUrlCache[fileId];
  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return "";
    const blob = await res.blob();
    if (!blob || !blob.size) return "";
    const objectUrl = URL.createObjectURL(blob);
    driveBlobUrlCache[fileId] = objectUrl;
    return objectUrl;
  } catch (_) {
    return "";
  }
}

async function prefetchDrivePhotoIndicators() {
  if (!accessToken || !Array.isArray(foods) || !foods.length) return;
  try {
    const { driveFolder } = getSettings();
    const folderId = await resolveDriveFolderId(driveFolder);

    let queryStr = `mimeType contains 'image/' and trashed = false`;
    if (folderId) {
      queryStr += ` and '${folderId}' in parents`;
    }

    const q = encodeURIComponent(queryStr);
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,thumbnailLink)&pageSize=500`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return;
    const data = await res.json();
    const allFiles = Array.isArray(data.files) ? data.files : [];

    for (const f of foods) {
      const key = normKey(f.name);
      if (!key) continue;
      const matched = allFiles.filter(
        (df) => df.id && !hiddenDrivePhotoIds.has(df.id) && fileMatchesFoodName(df.name || "", f.name)
      );
      driveGalleryCache[key] = matched.map((df) => {
        const hiResThumb = df.thumbnailLink ? String(df.thumbnailLink).replace(/=s\d+$/, "=s1600") : "";
        return {
          id: df.id,
          name: df.name || f.name,
          url: `https://lh3.googleusercontent.com/d/${df.id}`,
          fallbackUrl: hiResThumb
        };
      });
    }

    renderCatalog();
  } catch (_) {}
}

function foodHasImage(foodName) {
  const key = normKey(foodName);
  if (!key) return false;
  if (productPhotos[key]) return true;
  const cached = driveGalleryCache[key];
  return Array.isArray(cached) && cached.some((dp) => !dp.id || !hiddenDrivePhotoIds.has(dp.id));
}

async function fetchDrivePhotosForFood(productName) {
  const key = normKey(productName);
  if (!key || !accessToken) return [];
  if (driveGalleryCache[key]) return driveGalleryCache[key];

  const { driveFolder } = getSettings();
  const folderId = await resolveDriveFolderId(driveFolder);

  let queryStr = `mimeType contains 'image/' and trashed = false`;
  if (folderId) {
    queryStr += ` and '${folderId}' in parents`;
  } else {
    const slug = slugifyFoodName(productName);
    const terms = Array.from(new Set([productName, slug, key].map((t) => String(t || "").trim()).filter(Boolean)));
    const nameClauses = terms.map((t) => `name contains '${String(t).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`);
    if (nameClauses.length) {
      queryStr += ` and (${nameClauses.join(" or ")})`;
    }
  }

  const q = encodeURIComponent(queryStr);
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,thumbnailLink)&pageSize=50`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) return [];
  const data = await res.json();
  const rawFiles = Array.isArray(data.files) ? data.files : [];
  const matchedFiles = rawFiles.filter((f) => fileMatchesFoodName(f.name || "", productName));

  const items = matchedFiles.map((f) => {
    const hiResThumb = f.thumbnailLink ? String(f.thumbnailLink).replace(/=s\d+$/, "=s1600") : "";
    return {
      id: f.id,
      name: f.name || productName,
      url: `https://lh3.googleusercontent.com/d/${f.id}`,
      fallbackUrl: hiResThumb
    };
  });

  driveGalleryCache[key] = items;
  return items;
}

async function uploadPhotoToGoogleDrive(file, productName) {
  if (!accessToken) {
    requestToken("consent");
    throw new Error("Sign in with Google to upload photos to Drive.");
  }

  const { driveFolder } = getSettings();
  const folderId = await resolveDriveFolderId(driveFolder);
  if (driveFolder && driveFolder.trim() && !folderId) {
    throw new Error(`Could not find or create Drive folder "${driveFolder}". Check Drive permissions or re-sign in.`);
  }

  const safeSlug = slugifyFoodName(productName) || "food";
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const metadata = { name: `${safeSlug}-${Date.now()}.${ext}` };
  if (folderId) {
    metadata.parents = [folderId];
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
    editingDetailField = null;
  }
  selectedFoodName = foodName;
  renderDetailPanel();
  renderCatalog();
}

function closeProductDetail() {
  selectedFoodName = null;
  detailPhotoIndex = 0;
  currentDetailPhotos = [];
  editingDetailField = null;
  document.getElementById("productDetailPanel")?.classList.add("hidden");
  document.getElementById("catalogLayout")?.classList.remove("has-detail");
  renderCatalog();
}

document.getElementById("closeDetailBtn")?.addEventListener("click", closeProductDetail);

async function getNumericSheetId(spreadsheetId, tabTitle) {
  if (!accessToken || !spreadsheetId || !tabTitle) return null;
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const match = Array.isArray(data.sheets)
      ? data.sheets.find((s) => s.properties?.title === tabTitle)
      : null;
    return match && typeof match.properties?.sheetId === "number" ? match.properties.sheetId : null;
  } catch (_) {
    return null;
  }
}

async function deleteSheetRowByNumber(spreadsheetId, tabTitle, rowNumber) {
  if (!accessToken || !spreadsheetId || !tabTitle || !rowNumber || rowNumber < 2) return false;
  const numericSheetId = await getNumericSheetId(spreadsheetId, tabTitle);
  if (numericSheetId === null) return false;

  const startIndex = rowNumber - 1; // 0-based inclusive
  const endIndex = rowNumber;      // 0-based exclusive
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: numericSheetId,
                dimension: "ROWS",
                startIndex,
                endIndex
              }
            }
          }
        ]
      })
    }
  );
  return res.ok;
}

async function deleteFoodItem(food) {
  if (!food || !food.name) return;
  const foodName = food.name;
  const key = normKey(foodName);
  const confirmed = confirm(`Delete "${foodName}" from your food catalog? This will also remove it from scheduled meals and saved recipes.`);
  if (!confirmed) return;

  setText("detailPhotoStatus", `Deleting "${foodName}"...`);

  if (accessToken && food.rowNumber) {
    const { sheetId, sheetName } = getSettings();
    const deletedMain = await deleteSheetRowByNumber(sheetId, sheetName, food.rowNumber);
    if (!deletedMain) {
      setText("detailPhotoStatus", `Failed to delete row ${food.rowNumber} from "${sheetName}".`);
      return;
    }

    const lookupRow = lookupRowIndexByKey[key];
    if (lookupRow) {
      await deleteSheetRowByNumber(sheetId, "Lookup", lookupRow).catch(() => {});
    }

    // Re-sync from sheet so rowNumber & lookupRowIndexByKey reflect compacted rows accurately
    if (selectedFoodName === foodName) {
      selectedFoodName = null;
      editingDetailField = null;
      document.getElementById("productDetailPanel")?.classList.add("hidden");
      document.getElementById("catalogLayout")?.classList.remove("has-detail");
    }
    if (productPhotos[key]) {
      delete productPhotos[key];
      saveProductPhotos();
    }
    delete lookupByName[key];
    delete lookupRowIndexByKey[key];
    delete driveGalleryCache[key];

    mealEntries = mealEntries.filter((e) => normKey(e.foodName) !== key);
    savedRecipes = savedRecipes
      .map((r) => ({
        ...r,
        ingredients: Array.isArray(r.ingredients)
          ? r.ingredients.filter((ing) => normKey(ing.foodName) !== key)
          : []
      }))
      .filter((r) => r.ingredients.length > 0);
    saveRecipesToLocal();

    await fetchSheetData();
    await Promise.all([persistMealPlanToSheet(), persistRecipesToSheet()]);
    return;
  }

  // Local / offline fallback (no Google Sheet row deletion needed)
  foods = foods.filter((f) => normKey(f.name) !== key);
  if (productPhotos[key]) {
    delete productPhotos[key];
    saveProductPhotos();
  }
  delete lookupByName[key];
  delete lookupRowIndexByKey[key];
  delete driveGalleryCache[key];
  mealEntries = mealEntries.filter((e) => normKey(e.foodName) !== key);
  savedRecipes = savedRecipes
    .map((r) => ({
      ...r,
      ingredients: Array.isArray(r.ingredients)
        ? r.ingredients.filter((ing) => normKey(ing.foodName) !== key)
        : []
    }))
    .filter((r) => r.ingredients.length > 0);
  saveRecipesToLocal();

  if (selectedFoodName === foodName) {
    closeProductDetail();
  }
  recalculateMonthlyMetricsForAllFoods();
  renderApp();
}

document.getElementById("deleteFoodBtn")?.addEventListener("click", async () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  await deleteFoodItem(food);
});



function getDetailFieldRawValue(food, fieldKey) {
  if (fieldKey === "name") return food.name ?? "";
  if (fieldKey === "qtyLabel") return food.qtyLabel ?? "";
  if (fieldKey === "grams") return String(food.grams ?? 0);
  if (fieldKey === "price") return String(food.price ?? 0);
  if (fieldKey === "ratio") return String(getEffectiveMonthlyRatio(food));
  if (fieldKey === "nutri") return food.nutri ?? "C";
  if (fieldKey === "yuka") return String(food.yuka ?? 0);
  if (fieldKey === "off") return String(food.off ?? 0);
  if (fieldKey === "epi") return String(food.epi ?? 50);
  if (NUTRIENT_OR_ENERGY_KEYS.has(fieldKey)) {
    const lookup = lookupByName?.[normKey(food.name)];
    const val = lookup?.[fieldKey];
    return val !== undefined && val !== null ? String(val) : "0";
  }
  return "";
}

function renderDetailEditableInput(food, fieldKey) {
  const currentVal = getDetailFieldRawValue(food, fieldKey);
  if (fieldKey === "nutri") {
    const grade = String(currentVal || "C").toUpperCase();
    return `
      <select class="inline-input detail-inline-editor" data-detail-editor="${escapeHtml(fieldKey)}" aria-label="Nutri-Score">
        ${["A", "B", "C", "D", "E"].map((g) => `<option value="${g}" ${grade === g ? "selected" : ""}>${g}</option>`).join("")}
      </select>
    `;
  }
  if (fieldKey === "name" || fieldKey === "qtyLabel") {
    const extraCls = fieldKey === "name" ? "inline-input-name" : "";
    return `
      <input type="text" class="inline-input ${extraCls} detail-inline-editor" data-detail-editor="${escapeHtml(fieldKey)}" value="${escapeHtml(currentVal)}" />
    `;
  }
  return `
    <input type="number" step="any" class="inline-input inline-input-num detail-inline-editor" data-detail-editor="${escapeHtml(fieldKey)}" value="${escapeHtml(currentVal)}" />
  `;
}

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
  setText("detailSubMeta", `Base: ${food.qtyLabel || "—"} (${formatMetricVal(food.grams)}g) • Ratio: ${formatMetricVal(getEffectiveMonthlyRatio(food))}x • Monthly: ${formatMetricVal(getEffectiveMonthlyGrams(food))}g/4wk`);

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
        if (dp.id && hiddenDrivePhotoIds.has(dp.id)) continue;
        if (!photos.some((p) => p.url === dp.url)) {
          photos.push(dp);
        }
      }
    } catch (_) {}
  }

  currentDetailPhotos = photos;
  renderCatalog();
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
          <img src="${escapeHtml(activePhoto.url)}" alt="${escapeHtml(activePhoto.name)}" class="detail-photo-main" title="Click to enlarge" />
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

      const mainImgEl = galleryEl.querySelector(".detail-photo-main");
      if (mainImgEl) {
        let triedFallback = false;
        let triedBlob = false;
        mainImgEl.addEventListener("error", async () => {
          if (!triedFallback && activePhoto.fallbackUrl && mainImgEl.src !== activePhoto.fallbackUrl) {
            triedFallback = true;
            mainImgEl.src = activePhoto.fallbackUrl;
            return;
          }
          if (!triedBlob && activePhoto.id) {
            triedBlob = true;
            const blobUrl = await fetchDrivePhotoBlobUrl(activePhoto.id);
            if (blobUrl) {
              activePhoto.url = blobUrl;
              mainImgEl.src = blobUrl;
              return;
            }
          }
          setText("detailPhotoStatus", `Preview unavailable for ${activePhoto.name} — click image to retry or open.`);
        });
      }

      document.getElementById("prevPhotoBtn")?.addEventListener("click", () => {
        detailPhotoIndex = (detailPhotoIndex - 1 + photos.length) % photos.length;
        renderDetailPanel();
      });
      document.getElementById("nextPhotoBtn")?.addEventListener("click", () => {
        detailPhotoIndex = (detailPhotoIndex + 1) % photos.length;
        renderDetailPanel();
      });
      mainImgEl?.addEventListener("click", () => {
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
    { key: "name", label: "Product Name", val: food.name, rowClass: "" },
    { key: "qtyLabel", label: "Base Unit Label", val: food.qtyLabel || "—", rowClass: "" },
    { key: "grams", label: "Base Quantity (g)", val: formatMetricVal(food.grams), rowClass: "" },
    { key: "price", label: "Price (€ / base qty)", val: formatEuroVal(food.price ?? 0), rowClass: "" },
    { key: "ratio", label: "Monthly Ratio (x)", val: `${formatMetricVal(getEffectiveMonthlyRatio(food))}x`, rowClass: "" },
    { key: "monthlyGrams", label: "Monthly Quantity (g)", val: formatMetricVal(getEffectiveMonthlyGrams(food)), rowClass: "detail-section-end" },
    { key: "nutri", label: "Nutri-Score", val: food.nutri, rowClass: "" },
    { key: "yuka", label: "Yuka Score", val: food.yuka, rowClass: "" },
    { key: "off", label: "Open Food Facts", val: food.off, rowClass: "" },
    { key: "epi", label: "Epi Score", val: food.epi, rowClass: "" },
    { key: "healthScore", label: "Health Score", val: Number(food.healthScore).toFixed(1), rowClass: getDetailMetricTone("healthScore", "core", food.healthScore) },
    { key: "impact", label: "Dietary Impact", val: Number(food.impact).toFixed(1), rowClass: `${getDetailMetricTone("impact", "core", food.impact)} detail-section-end`.trim() },
    ...NUTRIENT_COLUMNS.map((c, idx) => ({
      key: c.key,
      label: c.label,
      val: formatMetricVal(lookup[c.key]),
      rowClass: `${getDetailMetricTone(c.key, "nutrient", lookup[c.key])}${idx === NUTRIENT_COLUMNS.length - 1 ? " detail-section-end" : ""}`.trim()
    })),
    ...ENERGY_COLUMNS.map((c) => ({
      key: c.key,
      label: c.label,
      val: formatMetricVal(lookup[c.key]),
      rowClass: getDetailMetricTone(c.key, "guardrail", lookup[c.key])
    }))
  ];

  const tableWrap = document.getElementById("detailInfoTableWrap");
  if (tableWrap) {
    tableWrap.innerHTML = `
      <p class="hint" style="margin:0 0 8px;">Click any value below to edit • Press <strong>Enter</strong> to save, <strong>Esc</strong> to cancel</p>
      <table class="detail-info-table">
        <tbody>
          ${infoRows.map(({ key, label, val, rowClass }) => {
            const isReadonly = READONLY_DETAIL_KEYS.has(key);
            const isEditing = !isReadonly && editingDetailField?.foodName === food.name && editingDetailField?.fieldKey === key;
            const cellContent = isEditing
              ? renderDetailEditableInput(food, key)
              : isReadonly
                ? `<strong>${escapeHtml(String(val))}</strong>`
                : `<button type="button" class="food-name-link detail-editable-btn" data-detail-field="${escapeHtml(key)}" title="Click to edit ${escapeHtml(label)}">${escapeHtml(String(val))}</button>`;
            return `
              <tr class="${rowClass}">
                <th>${escapeHtml(label)}</th>
                <td class="${isReadonly ? "readonly-cell" : ""}">${cellContent}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;

    tableWrap.querySelectorAll(".detail-editable-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        editingDetailField = {
          foodName: food.name,
          fieldKey: btn.dataset.detailField || ""
        };
        renderDetailPanel();
      });
    });

    const editorEl = tableWrap.querySelector(".detail-inline-editor");
    if (editorEl) {
      editorEl.focus();
      if (typeof editorEl.select === "function") {
        editorEl.select();
      }

      editorEl.addEventListener("keydown", async (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          if (isSavingDetailField) return;
          isSavingDetailField = true;
          try {
            const saved = await saveDetailFieldEdit(food, editingDetailField.fieldKey, editorEl.value);
            if (saved) {
              editingDetailField = null;
              await renderDetailPanel();
            }
          } finally {
            isSavingDetailField = false;
          }
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          editingDetailField = null;
          await renderDetailPanel();
        }
      });

      editorEl.addEventListener("blur", () => {
        if (isSavingDetailField) return;
        editingDetailField = null;
        renderDetailPanel();
      });
    }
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

const HIDDEN_DRIVE_PHOTOS_KEY = "fht_hidden_drive_photos";
let hiddenDrivePhotoIds = (() => {
  try {
    const arr = JSON.parse(localStorage.getItem(HIDDEN_DRIVE_PHOTOS_KEY));
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
})();

function saveHiddenDrivePhotos() {
  try {
    localStorage.setItem(HIDDEN_DRIVE_PHOTOS_KEY, JSON.stringify([...hiddenDrivePhotoIds]));
  } catch (_) {}
}

document.getElementById("removePhotoBtn")?.addEventListener("click", async () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  const key = normKey(food.name);
  const activePhoto = currentDetailPhotos[detailPhotoIndex] || null;

  if (!activePhoto) {
    delete productPhotos[key];
    saveProductPhotos();
    setText("detailPhotoStatus", "No photo to remove.");
    renderDetailPanel();
    return;
  }

  setText("detailPhotoStatus", "Removing photo...");
  const driveId = activePhoto.id || extractDriveFileIdFromUrl(activePhoto.url);
  if (productPhotos[key] && productPhotos[key] === activePhoto.url) {
    delete productPhotos[key];
    saveProductPhotos();
  }
  if (driveId) {
    hiddenDrivePhotoIds.add(driveId);
    saveHiddenDrivePhotos();
    await trashDriveFileIfPossible(driveId);
  }
  delete driveGalleryCache[key];
  if (detailPhotoIndex > 0) detailPhotoIndex -= 1;
  setText("detailPhotoStatus", "Photo removed.");
  await renderDetailPanel();
});

document.getElementById("removeAllPhotosBtn")?.addEventListener("click", async () => {
  const food = foods.find((f) => f.name === selectedFoodName);
  if (!food) return;
  const key = normKey(food.name);
  setText("detailPhotoStatus", "Removing all photos...");

  const allDriveIds = new Set();
  const manualId = extractDriveFileIdFromUrl(productPhotos[key]);
  if (manualId) allDriveIds.add(manualId);
  for (const p of currentDetailPhotos) {
    const id = p.id || extractDriveFileIdFromUrl(p.url);
    if (id) allDriveIds.add(id);
  }

  delete productPhotos[key];
  saveProductPhotos();

  for (const id of allDriveIds) {
    hiddenDrivePhotoIds.add(id);
    await trashDriveFileIfPossible(id);
  }
  saveHiddenDrivePhotos();
  delete driveGalleryCache[key];
  detailPhotoIndex = 0;
  setText("detailPhotoStatus", "All photos removed for this product.");
  await renderDetailPanel();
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

  imgEl.alt = activePhoto.name;
  imgEl.src = activePhoto.url;
  imgEl.onerror = async () => {
    if (activePhoto.fallbackUrl && imgEl.src !== activePhoto.fallbackUrl) {
      imgEl.src = activePhoto.fallbackUrl;
      return;
    }
    if (activePhoto.id) {
      const blobUrl = await fetchDrivePhotoBlobUrl(activePhoto.id);
      if (blobUrl && imgEl.src !== blobUrl) {
        activePhoto.url = blobUrl;
        imgEl.src = blobUrl;
      }
    }
  };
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
  renderBreakdownPanels();

  const totalMonthlyCost = computeTotalMonthlyCost(foods);
  setKpiValue(
    "monthlyCost",
    totalMonthlyCost,
    formatEuroVal(totalMonthlyCost),
    null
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
      const mGrams = getEffectiveMonthlyGrams(f);
      const metricVal = isHealthMode ? (Number(f.healthScore) || 0) : (Number(f.impact) || 0);
      const metricLabel = isHealthMode ? "Health Score" : "Dietary Impact";
      return `
        <div class="food-item">
          <div>
            <strong>${escapeHtml(f.name)}</strong>
            <div class="food-meta">Nutri ${f.nutri} • Yuka ${f.yuka} • OFF ${f.off} • Epi ${f.epi}${mGrams ? ` • ${formatMetricVal(mGrams)}g/4wk` : ""}</div>
          </div>
          <span class="badge ${scoreBadgeClass(metricVal)}" title="${metricLabel}">${metricVal.toFixed(1)}</span>
        </div>
      `;
    }).join("");
  }

  renderCatalog();
  renderBreakdownPanels();
  renderMealPlan();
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
    const hasPhoto = foodHasImage(f.name);
    const photoBadgeHtml = hasPhoto
      ? `<span class="food-photo-indicator" title="Has product photo" aria-label="Has product photo">📷</span>`
      : "";
    return `
      <tr data-food="${escapeHtml(f.name)}" class="${isSelected ? "selected-row" : ""}" style="cursor:pointer;">
        <td>
          <div class="food-name-cell">
            <button type="button" class="food-name-link" data-open-food="${escapeHtml(f.name)}">${escapeHtml(f.name)}</button>
            ${photoBadgeHtml}
          </div>
        </td>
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

// Quantities & Ratio toggle button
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
    price: parseFloat(document.getElementById("fPrice")?.value) || 0,
    ratio: 0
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
  } else if (tabName === "mealplan") {
    renderMealPlan();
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
  bindMealPlanFinderEvents();
  bindResyncSavedMealsButton();
  renderMealPlan();
  setTimeout(restoreSessionOnLoad, 400);
});
