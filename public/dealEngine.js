/**
 * Client-side filter/rank/paginate for Cloudflare static fallback
 * when /api/* is unavailable.
 */

function bedCount(listing) {
  return listing.bedrooms <= 0 ? 1 : listing.bedrooms;
}

function pricePerBed(listing) {
  return listing.rentWeekly / bedCount(listing);
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function filterListings(listings, filters) {
  return listings.filter((listing) => {
    if (filters.maxRent != null && listing.rentWeekly > filters.maxRent) {
      return false;
    }
    if (filters.minBeds != null && listing.bedrooms < filters.minBeds) {
      return false;
    }
    if (filters.suburbs?.length) {
      const wanted = new Set(
        filters.suburbs.map((s) => s.trim().toLowerCase()).filter(Boolean),
      );
      if (!wanted.has(listing.suburb.toLowerCase())) return false;
    }
    if (filters.propertyType && listing.propertyType !== filters.propertyType) {
      return false;
    }
    if (filters.minParking != null && listing.parking < filters.minParking) {
      return false;
    }
    if (filters.visitorParking && !listing.visitorParking) return false;
    if (filters.furnished && !listing.furnished) return false;
    return true;
  });
}

function rankDeals(listings, nowMs = Date.now()) {
  if (!listings.length) return [];
  const medianPpb = median(listings.map(pricePerBed));

  const ranked = listings.map((listing) => {
    const ppb = pricePerBed(listing);
    const ageDays = Math.max(
      0,
      (nowMs - new Date(listing.listedAt).getTime()) / 86400000,
    );
    const valueRatio = medianPpb > 0 ? (medianPpb - ppb) / medianPpb : 0;
    const valuePts = clamp((valueRatio + 0.35) / 0.7, 0, 1) * 55;
    const freshPts = Math.max(0, 1 - ageDays / 14) * 20;
    const parkingPts = Math.min(listing.parking, 2) * 4;
    const bathPts = clamp(listing.bathrooms / bedCount(listing), 0, 1) * 7;
    const amenityPts = parkingPts + bathPts;
    let availPts = 5;
    if (listing.availableFrom) {
      const days =
        (new Date(listing.availableFrom).getTime() - nowMs) / 86400000;
      if (!Number.isNaN(days)) {
        if (days <= 0) availPts = 10;
        else if (days <= 14) availPts = 8;
        else if (days <= 30) availPts = 5;
        else availPts = 2;
      }
    }
    const dealScore = Math.round(valuePts + freshPts + amenityPts + availPts);
    const beds =
      listing.bedrooms <= 0
        ? "a studio"
        : listing.bedrooms === 1
          ? "1 bed"
          : `${listing.bedrooms} beds`;
    const rent = `$${listing.rentWeekly}/week`;
    let whyDeal = `Matches your filters at ${rent}`;
    if (valuePts >= 40 && medianPpb > 0 && ppb < medianPpb * 0.9) {
      whyDeal = `${rent} for ${beds} punches above the pack — one of the stronger value picks in this shortlist`;
    } else if (freshPts >= 16 && ageDays <= 1) {
      whyDeal = `Listed today at ${rent} — early look before applications stack up`;
    } else if (freshPts >= 14 && ageDays <= 3) {
      whyDeal = `Still fresh (${Math.max(1, Math.round(ageDays))}d old) at ${rent} — worth moving quick`;
    } else if (amenityPts >= 12 && listing.parking > 0) {
      whyDeal = `${listing.parking} car space(s) at ${rent} — amenities lift this deal`;
    } else if (ppb <= medianPpb) {
      whyDeal = `Solid mid-pack pick: ${rent} for ${beds}, competitive with similar matches`;
    }

    return {
      ...listing,
      pricePerBed: Number(ppb.toFixed(1)),
      dealScore,
      whyDeal,
    };
  });

  ranked.sort((a, b) => {
    if (b.dealScore !== a.dealScore) return b.dealScore - a.dealScore;
    if (a.pricePerBed !== b.pricePerBed) return a.pricePerBed - b.pricePerBed;
    return a.rentWeekly - b.rentWeekly;
  });
  return ranked;
}

function paginate(items, page, pageSize) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    count: total,
    page: safePage,
    pageSize,
    totalPages,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages,
    generatedAt: new Date().toISOString(),
    deals: items.slice(start, start + pageSize),
  };
}

export function buildDealsFromListings(listings, params) {
  const filters = {
    maxRent: params.maxRent ? Number(params.maxRent) : undefined,
    minBeds: params.minBeds != null ? Number(params.minBeds) : undefined,
    suburbs: params.suburbs
      ? String(params.suburbs)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined,
    propertyType: params.propertyType || "",
    minParking: params.minParking ? Number(params.minParking) : undefined,
    visitorParking: params.visitorParking === "1" || params.visitorParking === "true",
    furnished: params.furnished === "1" || params.furnished === "true",
  };
  const page = Number(params.page) || 1;
  const pageSize = Number(params.pageSize) || 5;
  const filtered = filterListings(listings, filters);
  const ranked = rankDeals(filtered);
  return paginate(ranked, page, pageSize);
}
