const maxRent = document.getElementById("maxRent");
const maxRentOut = document.getElementById("maxRentOut");
const minBeds = document.getElementById("minBeds");
const propertyType = document.getElementById("propertyType");
const suburbList = document.getElementById("suburbList");
const applyBtn = document.getElementById("applyBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusEl = document.getElementById("status");
const dealList = document.getElementById("dealList");
const dealsMeta = document.getElementById("dealsMeta");
const lastRefreshedEl = document.getElementById("lastRefreshed");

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

const DEFAULT_SUBURBS = [
  "West End",
  "South Brisbane",
  "Fortitude Valley",
  "Paddington",
];

function setStatus(message) {
  statusEl.textContent = message ?? "";
}

function selectedSuburbs() {
  return [...suburbList.querySelectorAll('input[type="checkbox"]:checked')].map(
    (el) => el.value,
  );
}

function queryString() {
  const params = new URLSearchParams();
  params.set("maxRent", maxRent.value);
  params.set("minBeds", minBeds.value);
  const type = propertyType.value;
  if (type) params.set("propertyType", type);
  const suburbs = selectedSuburbs();
  if (suburbs.length) params.set("suburbs", suburbs.join(","));
  return params.toString();
}

function renderSuburbs(suburbs) {
  suburbList.innerHTML = "";
  for (const suburb of suburbs) {
    const id = `suburb-${suburb.replace(/\s+/g, "-").toLowerCase()}`;
    const label = document.createElement("label");
    label.htmlFor = id;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.value = suburb;
    input.checked = DEFAULT_SUBURBS.includes(suburb);
    label.append(input, document.createTextNode(suburb));
    suburbList.append(label);
  }
}

function formatBeds(n) {
  if (n <= 0) return "Studio";
  return `${n} bed`;
}

function renderDeals(payload) {
  const deals = payload.deals ?? [];
  dealsMeta.textContent =
    deals.length === 0
      ? "No matches — loosen filters"
      : `${deals.length} match${deals.length === 1 ? "" : "es"} · tap card for Domain detail`;

  dealList.innerHTML = "";
  if (deals.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent =
      "Nothing in range. Try a higher budget or fewer suburb filters.";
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
      deal.parking ? `${deal.parking} car` : "no parking",
      deal.propertyType,
      sourceLabel(deal.source),
      `score ${deal.dealScore}`,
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

async function loadMeta() {
  const res = await fetch("/api/meta");
  if (!res.ok) throw new Error("Could not load suburbs");
  const data = await res.json();
  renderSuburbs(data.suburbs ?? []);
  lastRefreshedEl.textContent = formatRefreshed(data.lastRefreshedAt);
}

async function loadDeals() {
  setStatus("Loading deals…");
  applyBtn.disabled = true;
  try {
    const res = await fetch(`/api/deals/today?${queryString()}`);
    if (!res.ok) throw new Error("Failed to load deals");
    const data = await res.json();
    renderDeals(data);
    setStatus("");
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
  loadDeals();
});

refreshBtn.addEventListener("click", () => {
  refreshListings();
});

for (const el of [minBeds, propertyType]) {
  el.addEventListener("change", () => loadDeals());
}

maxRent.addEventListener("change", () => loadDeals());

suburbList.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement) loadDeals();
});

maxRentOut.textContent = `$${maxRent.value}`;

loadMeta()
  .then(() => loadDeals())
  .catch((err) => {
    setStatus(err instanceof Error ? err.message : "Startup failed");
  });
