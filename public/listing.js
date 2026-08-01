const detail = document.getElementById("detail");
const statusEl = document.getElementById("detailStatus");

function formatBeds(n) {
  if (n <= 0) return "Studio";
  return `${n} bed`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

async function load() {
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    statusEl.textContent = "Missing listing id.";
    return;
  }

  try {
    let listing = null;
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(id)}`);
      if (res.ok) {
        const data = await res.json();
        listing = data.listing;
      } else {
        throw new Error("api");
      }
    } catch {
      const listings = await fetch("/data/listings.json").then((r) => {
        if (!r.ok) throw new Error("Failed to load listing");
        return r.json();
      });
      listing = listings.find((item) => item.id === id) ?? null;
      if (!listing) {
        statusEl.textContent = "Listing not found.";
        return;
      }
    }

    document.title = `${listing.title} · RentLens`;

    detail.hidden = false;
    statusEl.textContent = "";
    detail.innerHTML = `
      <p class="eyebrow">${listing.suburb} · ${listing.postcode || "Brisbane"}</p>
      <h1 class="detail-title"></h1>
      <p class="detail-address"></p>
      <p class="detail-price"><strong></strong> <span>per week</span></p>
      <div class="deal-meta detail-chips"></div>
      <p class="why detail-why"></p>
      <dl class="detail-grid">
        <div><dt>Address</dt><dd class="span-2"></dd></div>
        <div><dt>Bedrooms</dt><dd></dd></div>
        <div><dt>Bathrooms</dt><dd></dd></div>
        <div><dt>Parking</dt><dd></dd></div>
        <div><dt>Visitor parking</dt><dd></dd></div>
        <div><dt>Furnished</dt><dd></dd></div>
        <div><dt>Type</dt><dd></dd></div>
        <div><dt>Available</dt><dd></dd></div>
        <div><dt>Listed</dt><dd></dd></div>
        <div><dt>Deal score</dt><dd></dd></div>
      </dl>
      <div class="detail-actions">
        <a class="btn primary" id="externalLink" target="_blank" rel="noopener noreferrer">
          Open listing
        </a>
        <a class="btn ghost" href="/">Back to deals</a>
      </div>
    `;

    const fullAddress = listing.address
      ? `${listing.address}, ${listing.suburb} QLD ${listing.postcode || ""}`.trim()
      : `${listing.suburb} QLD ${listing.postcode || ""}`.trim();

    detail.querySelector(".detail-title").textContent = listing.title;
    detail.querySelector(".detail-address").textContent = fullAddress;
    detail.querySelector(".detail-price strong").textContent =
      `$${listing.rentWeekly}`;

    const chips = detail.querySelector(".detail-chips");
    for (const text of [
      formatBeds(listing.bedrooms),
      `${listing.bathrooms} bath`,
      listing.parking ? `${listing.parking} car` : "no parking",
      ...(listing.visitorParking ? ["visitor parking"] : []),
      listing.furnished ? "furnished" : "unfurnished",
      listing.propertyType,
      listing.source || "seed",
    ]) {
      const chip = document.createElement("span");
      chip.className =
        text === (listing.source || "seed")
          ? `chip source source-${listing.source || "seed"}`
          : "chip";
      chip.textContent = text;
      chips.append(chip);
    }

    detail.querySelector(".detail-why").textContent =
      listing.whyDeal || "Matches your search filters.";

    const dds = detail.querySelectorAll(".detail-grid dd");
    const values = [
      fullAddress,
      formatBeds(listing.bedrooms),
      String(listing.bathrooms),
      listing.parking ? String(listing.parking) : "None",
      listing.visitorParking ? "Yes" : "No",
      listing.furnished ? "Yes" : "No",
      listing.propertyType,
      formatDate(listing.availableFrom),
      formatDate(listing.listedAt),
      listing.dealScore != null ? String(Math.round(listing.dealScore)) : "—",
    ];
    dds.forEach((dd, i) => {
      dd.textContent = values[i] ?? "—";
    });

    const external = detail.querySelector("#externalLink");
    external.href = listing.url || "#";
  } catch (err) {
    statusEl.textContent =
      err instanceof Error ? err.message : "Something went wrong";
  }
}

load();
