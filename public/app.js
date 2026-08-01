import { buildDealsFromListings } from "./dealEngine.js";

const maxRent = document.getElementById("maxRent");
const maxRentOut = document.getElementById("maxRentOut");
const minBeds = document.getElementById("minBeds");
const propertyType = document.getElementById("propertyType");
const parking1 = document.getElementById("parking1");
const parking2 = document.getElementById("parking2");
const visitorParking = document.getElementById("visitorParking");
const furnished = document.getElementById("furnished");
const suburbList = document.getElementById("suburbList");
const suburbSearch = document.getElementById("suburbSearch");
const suburbSuggestions = document.getElementById("suburbSuggestions");
const suburbCount = document.getElementById("suburbCount");
const suburbInnerBtn = document.getElementById("suburbInner");
const suburbAllBtn = document.getElementById("suburbAll");
const suburbClearBtn = document.getElementById("suburbClear");
const applyBtn = document.getElementById("applyBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusEl = document.getElementById("status");
const dealList = document.getElementById("dealList");
const dealsMeta = document.getElementById("dealsMeta");
const lastRefreshedEl = document.getElementById("lastRefreshed");
const paginationEl = document.getElementById("pagination");
const pagePrevBtn = document.getElementById("pagePrev");
const pageNextBtn = document.getElementById("pageNext");
const pageStatusEl = document.getElementById("pageStatus");

const STORAGE_KEY = "rentlens.suburbs";
const PAGE_SIZE = 5;
let currentPage = 1;

/** Fallback if /api/meta has no innerSuburbs yet. */
const DEFAULT_INNER_SUBURBS = [
  "West End",
  "South Brisbane",
  "Fortitude Valley",
  "Paddington",
  "Spring Hill",
  "Highgate Hill",
  "New Farm",
  "Teneriffe",
  "Kelvin Grove",
  "Woolloongabba",
  "Kangaroo Point",
  "Newstead",
  "Bowen Hills",
  "Milton",
  "Auchenflower",
];

/** Used when API + /data/suburbs.json are unavailable (e.g. odd static hosts). */
const FALLBACK_SUBURBS = [
  "Annerley",
  "Ascot",
  "Ashgrove",
  "Auchenflower",
  "Bardon",
  "Bowen Hills",
  "Bulimba",
  "Camp Hill",
  "Cannon Hill",
  "Clayfield",
  "Coorparoo",
  "East Brisbane",
  "Fortitude Valley",
  "Greenslopes",
  "Hamilton",
  "Hawthorne",
  "Highgate Hill",
  "Kangaroo Point",
  "Kelvin Grove",
  "Milton",
  "Morningside",
  "New Farm",
  "Newstead",
  "Norman Park",
  "Paddington",
  "Red Hill",
  "South Brisbane",
  "Spring Hill",
  "St Lucia",
  "Taringa",
  "Teneriffe",
  "Toowong",
  "West End",
  "Woolloongabba",
  "Wynnum",
];

/** @type {string[]} */
let allSuburbs = [];
/** @type {string[]} */
let innerSuburbs = [...DEFAULT_INNER_SUBURBS];
/** @type {Set<string>} */
let selectedSuburbSet = new Set();
const TOP_CHIP_COUNT = 5;
const SUGGESTION_LIMIT = 5;

function sourceLabel(source) {
  if (source === "realestate") return "realestate";
  if (source === "domain") return "domain";
  return "seed";
}

function formatRefreshed(iso) {
  if (!iso) return "Last refreshed: unknown";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Last refreshed: unknown";
  return `Last refreshed: ${d.toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function setStatus(message) {
  statusEl.textContent = message ?? "";
}

function selectedSuburbs() {
  return [...selectedSuburbSet];
}

function saveSuburbSelection(selected) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  } catch {
    // ignore quota / private mode
  }
}

function loadSavedSuburbs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === "string") : null;
  } catch {
    return null;
  }
}

function topChipSuburbs() {
  const available = new Set(allSuburbs);
  const chips = [];
  for (const name of innerSuburbs) {
    if (chips.length >= TOP_CHIP_COUNT) break;
    if (available.has(name)) chips.push(name);
  }
  for (const name of allSuburbs) {
    if (chips.length >= TOP_CHIP_COUNT) break;
    if (!chips.includes(name)) chips.push(name);
  }
  return chips;
}

function defaultSelected(suburbs) {
  const available = new Set(suburbs);
  const saved = loadSavedSuburbs();
  if (saved && saved.length) {
    const kept = saved.filter((s) => available.has(s));
    if (kept.length) return kept;
  }
  return topChipSuburbs().filter((s) => available.has(s));
}

function updateSuburbCount() {
  const selected = selectedSuburbSet.size;
  const total = allSuburbs.length;
  suburbCount.textContent =
    total === 0 ? "" : `(${selected} of ${total} selected)`;
}

function syncSuburbSelection(nextSelected, { reload = true } = {}) {
  selectedSuburbSet = new Set(nextSelected);
  saveSuburbSelection(selectedSuburbs());
  renderSuburbChips();
  updateSuburbCount();
  if (reload) resetToFirstPageAndLoad();
}

function parkingChip(deal) {
  const parts = [];
  if (deal.parking > 0) parts.push(`${deal.parking} car`);
  else parts.push("no parking");
  if (deal.visitorParking) parts.push("visitor parking");
  return parts;
}

function queryString() {
  const params = new URLSearchParams();
  params.set("maxRent", maxRent.value);
  params.set("minBeds", minBeds.value);
  params.set("page", String(currentPage));
  params.set("pageSize", String(PAGE_SIZE));
  const type = propertyType.value;
  if (type) params.set("propertyType", type);
  // 1+ and 2+ are mutually exclusive in the UI; prefer the checked one.
  if (parking2.checked) params.set("minParking", "2");
  else if (parking1.checked) params.set("minParking", "1");
  if (visitorParking.checked) params.set("visitorParking", "1");
  if (furnished.checked) params.set("furnished", "1");
  const suburbs = selectedSuburbs();
  if (suburbs.length) params.set("suburbs", suburbs.join(","));
  return params.toString();
}

function resetToFirstPageAndLoad() {
  currentPage = 1;
  loadDeals();
}

/** @type {string[]} */
let suburbMatches = [];
let suburbActiveIndex = -1;

function matchingSuburbs(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return allSuburbs
    .filter((name) => name.toLowerCase().includes(q))
    .slice(0, SUGGESTION_LIMIT);
}

function hideSuburbSuggestions() {
  suburbSuggestions.hidden = true;
  suburbSuggestions.innerHTML = "";
  suburbSearch.setAttribute("aria-expanded", "false");
  suburbActiveIndex = -1;
  suburbMatches = [];
}

function setActiveSuggestion(index) {
  const buttons = suburbSuggestions.querySelectorAll("button[data-suburb]");
  if (!buttons.length) {
    suburbActiveIndex = -1;
    return;
  }
  suburbActiveIndex = Math.max(0, Math.min(index, buttons.length - 1));
  buttons.forEach((btn, i) => {
    btn.setAttribute("aria-selected", i === suburbActiveIndex ? "true" : "false");
  });
  buttons[suburbActiveIndex]?.scrollIntoView({ block: "nearest" });
}

function renderSuburbSuggestions(query) {
  suburbMatches = matchingSuburbs(query);
  suburbSuggestions.innerHTML = "";

  if (!query.trim()) {
    hideSuburbSuggestions();
    return;
  }

  if (suburbMatches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "suburb-suggestion-empty";
    empty.textContent = "No suburbs match";
    suburbSuggestions.append(empty);
    suburbSuggestions.hidden = false;
    suburbSearch.setAttribute("aria-expanded", "true");
    suburbActiveIndex = -1;
    return;
  }

  const selected = new Set(selectedSuburbs());
  suburbMatches.forEach((name, i) => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.suburb = name;
    btn.setAttribute("aria-selected", "false");
    btn.textContent = selected.has(name) ? `${name} · selected` : name;
    btn.addEventListener("mousedown", (event) => {
      event.preventDefault();
      pickSuburbSuggestion(name);
    });
    li.append(btn);
    suburbSuggestions.append(li);
    if (i === 0) suburbActiveIndex = 0;
  });

  suburbSuggestions.hidden = false;
  suburbSearch.setAttribute("aria-expanded", "true");
  setActiveSuggestion(0);
}

function toggleSuburb(name, checked) {
  const next = new Set(selectedSuburbSet);
  if (checked) next.add(name);
  else next.delete(name);
  syncSuburbSelection(next);
}

function pickSuburbSuggestion(name) {
  toggleSuburb(name, true);
  suburbSearch.value = "";
  hideSuburbSuggestions();
  suburbSearch.focus();
}

function setSuburbChecks(predicate) {
  syncSuburbSelection(allSuburbs.filter((name) => predicate(name)));
}

function renderSuburbChips() {
  suburbList.innerHTML = "";
  for (const suburb of topChipSuburbs()) {
    const id = `suburb-${suburb.replace(/\s+/g, "-").toLowerCase()}`;
    const label = document.createElement("label");
    label.htmlFor = id;
    label.dataset.suburb = suburb;

    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.value = suburb;
    input.checked = selectedSuburbSet.has(suburb);

    const text = document.createElement("span");
    text.textContent = suburb;

    label.append(input, text);
    suburbList.append(label);
  }
}

function renderSuburbs(suburbs) {
  allSuburbs = [...suburbs];
  selectedSuburbSet = new Set(defaultSelected(suburbs));
  saveSuburbSelection(selectedSuburbs());
  renderSuburbChips();
  hideSuburbSuggestions();
  updateSuburbCount();
}

function formatBeds(n) {
  if (n <= 0) return "Studio";
  return `${n} bed`;
}

function renderPagination(payload) {
  const total = payload.count ?? 0;
  const page = payload.page ?? 1;
  const totalPages = payload.totalPages ?? 0;
  currentPage = page;

  if (total === 0 || totalPages <= 1) {
    paginationEl.hidden = true;
    return;
  }

  paginationEl.hidden = false;
  pagePrevBtn.disabled = !payload.hasPrev;
  pageNextBtn.disabled = !payload.hasNext;
  pageStatusEl.textContent = `Page ${page} of ${totalPages}`;
}

function renderDeals(payload) {
  const deals = payload.deals ?? [];
  const total = payload.count ?? deals.length;
  dealsMeta.textContent =
    total === 0
      ? "No matches — loosen filters"
      : `${total} match${total === 1 ? "" : "es"} · tap card for listing`;

  renderPagination(payload);

  dealList.innerHTML = "";
  if (deals.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent =
      "Nothing in range. Try a higher max rent or fewer suburb filters.";
    dealList.append(empty);
    return;
  }

  deals.forEach((deal, index) => {
    const article = document.createElement("article");
    article.className = "deal";
    article.style.animationDelay = `${Math.min(index, 8) * 0.05}s`;

    const addressLine = deal.address
      ? `${deal.address}, ${deal.suburb}`
      : `${deal.suburb}${deal.postcode ? ` ${deal.postcode}` : ""}`;

    article.innerHTML = `
      <a class="deal-main" target="_blank" rel="noopener noreferrer">
        <div class="deal-body">
          <div class="deal-top">
            <div>
              <h3 class="deal-title"></h3>
              <p class="deal-suburb"></p>
            </div>
            <div class="price">
              <strong></strong>
              <span></span>
            </div>
          </div>
          <div class="deal-meta"></div>
          <p class="why"></p>
        </div>
      </a>
      <div class="deal-footer">
        <a class="deal-domain" target="_blank" rel="noopener noreferrer">Open listing →</a>
        <a class="deal-lens">RentLens notes</a>
      </div>
    `;

    const main = article.querySelector(".deal-main");
    const domainLink = article.querySelector(".deal-domain");
    const lensLink = article.querySelector(".deal-lens");

    main.href = deal.url;
    domainLink.href = deal.url;
    lensLink.href = `/listing.html?id=${encodeURIComponent(deal.id)}`;

    article.querySelector(".deal-title").textContent = deal.title;
    article.querySelector(".deal-suburb").textContent = addressLine;
    article.querySelector(".price strong").textContent = `$${deal.rentWeekly}`;
    article.querySelector(".price span").textContent = "per week";

    const meta = article.querySelector(".deal-meta");
    const chips = [
      formatBeds(deal.bedrooms),
      `${deal.bathrooms} bath`,
      ...parkingChip(deal),
      deal.furnished ? "furnished" : "unfurnished",
      deal.propertyType,
      sourceLabel(deal.source),
      `score ${Math.round(deal.dealScore)}`,
    ];
    chips.forEach((text, i) => {
      const chip = document.createElement("span");
      const isScore = i === chips.length - 1;
      const isSource = text === sourceLabel(deal.source);
      chip.className = isScore
        ? "chip score"
        : isSource
          ? `chip source source-${sourceLabel(deal.source)}`
          : "chip";
      chip.textContent = text;
      meta.append(chip);
    });

    article.querySelector(".why").textContent = deal.whyDeal;
    dealList.append(article);
  });
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function applyMetaPayload(data) {
  const suburbs = Array.isArray(data.suburbs) ? data.suburbs : [];
  renderSuburbs(suburbs.length ? suburbs : DEFAULT_INNER_SUBURBS);
  if (Array.isArray(data.innerSuburbs) && data.innerSuburbs.length) {
    innerSuburbs = data.innerSuburbs.filter((s) => typeof s === "string");
  }
  if (data.lastRefreshedAt) {
    lastRefreshedEl.textContent = formatRefreshed(data.lastRefreshedAt);
  }
}

async function loadMeta() {
  // Prefer live API; on Cloudflare static hosting /api/* often 404s.
  try {
    applyMetaPayload(await fetchJson("/api/meta"));
    return;
  } catch {
    // fall through
  }

  try {
    applyMetaPayload(await fetchJson("/data/suburbs.json"));
    lastRefreshedEl.textContent = "Suburb catalog (static)";
    return;
  } catch {
    // fall through
  }

  renderSuburbs(FALLBACK_SUBURBS);
  lastRefreshedEl.textContent = "Suburb catalog (built-in)";
}

async function loadDeals() {
  setStatus("Loading deals…");
  applyBtn.disabled = true;
  try {
    try {
      const data = await fetchJson(`/api/deals/today?${queryString()}`);
      renderDeals(data);
      setStatus("");
      return;
    } catch {
      // Cloudflare static / old worker without API
    }

    const listings = await fetchJson("/data/listings.json");
    const params = Object.fromEntries(new URLSearchParams(queryString()));
    const data = buildDealsFromListings(listings, params);
    renderDeals(data);
    setStatus("Showing seed deals (static)");
  } catch (err) {
    setStatus(err instanceof Error ? err.message : "Something went wrong");
  } finally {
    applyBtn.disabled = false;
  }
}

async function refreshListings() {
  setStatus("Refreshing Domain + realestate.com.au…");
  refreshBtn.disabled = true;
  try {
    const res = await fetch("/api/refresh", { method: "POST" });
    const data = await res.json();
    setStatus(data.message || (data.ok ? "Refreshed" : "Kept cache"));
    await loadMeta();
    await loadDeals();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : "Refresh failed");
  } finally {
    refreshBtn.disabled = false;
  }
}

maxRent.addEventListener("input", () => {
  maxRentOut.textContent = `$${maxRent.value}`;
});

applyBtn.addEventListener("click", () => {
  resetToFirstPageAndLoad();
});

refreshBtn.addEventListener("click", () => {
  refreshListings();
});

for (const el of [minBeds, propertyType, visitorParking, furnished]) {
  el.addEventListener("change", () => resetToFirstPageAndLoad());
}

parking1.addEventListener("change", () => {
  if (parking1.checked) parking2.checked = false;
  resetToFirstPageAndLoad();
});

parking2.addEventListener("change", () => {
  if (parking2.checked) parking1.checked = false;
  resetToFirstPageAndLoad();
});

maxRent.addEventListener("change", () => resetToFirstPageAndLoad());

suburbList.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement) {
    toggleSuburb(event.target.value, event.target.checked);
  }
});

function scrollToDeals() {
  document
    .getElementById("dealsHeading")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

pagePrevBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    loadDeals().then(scrollToDeals);
  }
});

pageNextBtn.addEventListener("click", () => {
  currentPage += 1;
  loadDeals().then(scrollToDeals);
});

suburbSearch.addEventListener("input", () => {
  renderSuburbSuggestions(suburbSearch.value);
});

suburbSearch.addEventListener("keydown", (event) => {
  if (suburbSuggestions.hidden && event.key !== "Escape") return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (suburbSuggestions.hidden) renderSuburbSuggestions(suburbSearch.value);
    setActiveSuggestion(suburbActiveIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    setActiveSuggestion(suburbActiveIndex - 1);
  } else if (event.key === "Enter") {
    if (suburbActiveIndex >= 0 && suburbMatches[suburbActiveIndex]) {
      event.preventDefault();
      pickSuburbSuggestion(suburbMatches[suburbActiveIndex]);
    }
  } else if (event.key === "Escape") {
    hideSuburbSuggestions();
  }
});

suburbSearch.addEventListener("blur", () => {
  // Delay so mousedown on a suggestion can fire first.
  window.setTimeout(() => hideSuburbSuggestions(), 120);
});

document.addEventListener("click", (event) => {
  const wrap = suburbSearch.closest(".suburb-search-wrap");
  if (wrap && !wrap.contains(event.target)) hideSuburbSuggestions();
});

suburbInnerBtn.addEventListener("click", () => {
  const inner = new Set(innerSuburbs);
  setSuburbChecks((name) => inner.has(name));
});

suburbAllBtn.addEventListener("click", () => {
  setSuburbChecks(() => true);
});

suburbClearBtn.addEventListener("click", () => {
  setSuburbChecks(() => false);
});

maxRentOut.textContent = `$${maxRent.value}`;

loadMeta()
  .then(() => loadDeals())
  .catch((err) => {
    setStatus(err instanceof Error ? err.message : "Startup failed");
  });
