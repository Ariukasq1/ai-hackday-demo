import type { Listing, RankedListing } from "./types.js";

export function bedCount(listing: Listing): number {
  return listing.bedrooms <= 0 ? 1 : listing.bedrooms;
}

export function pricePerBed(listing: Listing): number {
  return listing.rentWeekly / bedCount(listing);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2;
  }
  return sorted[mid]!;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function ageDaysSince(listedAt: string, nowMs: number): number {
  const ageMs = nowMs - new Date(listedAt).getTime();
  return Math.max(0, ageMs / (1000 * 60 * 60 * 24));
}

function daysUntilAvailable(availableFrom: string | undefined, nowMs: number): number | null {
  if (!availableFrom) return null;
  const availMs = new Date(availableFrom).getTime();
  if (Number.isNaN(availMs)) return null;
  return (availMs - nowMs) / (1000 * 60 * 60 * 24);
}

/** Value vs filter-set median $/bed → 0–55 pts */
function valuePoints(ppb: number, medianPpb: number): number {
  if (medianPpb <= 0) return 27.5;
  // +35% below median → full; at median → ~half; 35%+ above → 0
  const valueRatio = (medianPpb - ppb) / medianPpb;
  const norm = clamp((valueRatio + 0.35) / 0.7, 0, 1);
  return norm * 55;
}

/** Fresher listings → 0–20 pts (full within ~3 days, fades by day 14) */
function freshnessPoints(ageDays: number): number {
  return Math.max(0, 1 - ageDays / 14) * 20;
}

/** Parking + bath/bed → 0–15 pts */
function amenityPoints(listing: Listing): number {
  const parkingPts = Math.min(listing.parking, 2) * 4; // 0 / 4 / 8
  const bathRatio = listing.bathrooms / bedCount(listing);
  const bathPts = clamp(bathRatio, 0, 1) * 7; // 1 bath per bed = full
  return parkingPts + bathPts;
}

/** Available now / soon → 0–10 pts */
function availabilityPoints(availableFrom: string | undefined, nowMs: number): number {
  const days = daysUntilAvailable(availableFrom, nowMs);
  if (days == null) return 5;
  if (days <= 0) return 10;
  if (days <= 14) return 8;
  if (days <= 30) return 5;
  return 2;
}

function bedLabel(listing: Listing): string {
  if (listing.bedrooms <= 0) return "a studio";
  if (listing.bedrooms === 1) return "1 bed";
  return `${listing.bedrooms} beds`;
}

function explainDeal(input: {
  ppb: number;
  medianPpb: number;
  ageDays: number;
  listing: Listing;
  valuePts: number;
  freshPts: number;
  amenityPts: number;
  availPts: number;
  dealScore: number;
}): string {
  const {
    ppb,
    medianPpb,
    ageDays,
    listing,
    valuePts,
    freshPts,
    amenityPts,
    availPts,
    dealScore,
  } = input;
  const beds = bedLabel(listing);
  const rent = `$${listing.rentWeekly}/week`;

  if (valuePts >= 40 && medianPpb > 0 && ppb < medianPpb * 0.9) {
    return `${rent} for ${beds} punches above the pack — one of the stronger value picks in this shortlist`;
  }
  if (freshPts >= 16 && ageDays <= 1) {
    return `Listed today at ${rent} — early look before applications stack up`;
  }
  if (freshPts >= 14 && ageDays <= 3) {
    return `Still fresh (${Math.max(1, Math.round(ageDays))}d old) at ${rent} — worth moving quick`;
  }
  if (amenityPts >= 12 && listing.parking > 0) {
    const spaces =
      listing.parking === 1 ? "1 car space" : `${listing.parking} car spaces`;
    return `${spaces}${listing.visitorParking ? " plus visitor parking" : ""} at ${rent} — amenities lift this deal`;
  }
  if (availPts >= 8) {
    return `Available soon at ${rent} — easier to lock in without a long wait`;
  }
  if (ppb <= medianPpb) {
    return `Solid mid-pack pick: ${rent} for ${beds}, competitive with similar matches`;
  }
  if (dealScore >= 55) {
    return `Balanced option at ${rent} — filters fit, score ${dealScore}/100`;
  }
  return `Matches your filters at ${rent} — higher rent per space than the best picks here`;
}

/**
 * Higher score = better deal (0–100).
 * Mix: value vs median $/bed (55) + freshness (20) + amenities (15) + availability (10).
 */
export function rankDeals(
  listings: Listing[],
  nowMs: number = Date.now(),
): RankedListing[] {
  if (listings.length === 0) return [];

  const ppbValues = listings.map(pricePerBed);
  const medianPpb = median(ppbValues);

  const ranked: RankedListing[] = listings.map((listing) => {
    const ppb = pricePerBed(listing);
    const ageDays = ageDaysSince(listing.listedAt, nowMs);
    const valuePts = valuePoints(ppb, medianPpb);
    const freshPts = freshnessPoints(ageDays);
    const amenityPts = amenityPoints(listing);
    const availPts = availabilityPoints(listing.availableFrom, nowMs);
    const dealScore = Math.round(valuePts + freshPts + amenityPts + availPts);

    return {
      ...listing,
      pricePerBed: Number(ppb.toFixed(1)),
      dealScore,
      whyDeal: explainDeal({
        ppb,
        medianPpb,
        ageDays,
        listing,
        valuePts,
        freshPts,
        amenityPts,
        availPts,
        dealScore,
      }),
    };
  });

  ranked.sort((a, b) => {
    if (b.dealScore !== a.dealScore) return b.dealScore - a.dealScore;
    if (a.pricePerBed !== b.pricePerBed) return a.pricePerBed - b.pricePerBed;
    if (a.rentWeekly !== b.rentWeekly) return a.rentWeekly - b.rentWeekly;
    return (
      new Date(b.listedAt).getTime() - new Date(a.listedAt).getTime()
    );
  });

  return ranked;
}
