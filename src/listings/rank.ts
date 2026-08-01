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

export function rankDeals(listings: Listing[]): RankedListing[] {
  if (listings.length === 0) return [];

  const ppbValues = listings.map(pricePerBed);
  const medianPpb = median(ppbValues);

  const ranked: RankedListing[] = listings.map((listing) => {
    const ppb = pricePerBed(listing);
    // Higher score = better deal. Reward below-median $/bed and freshness.
    const valueBoost = medianPpb > 0 ? (medianPpb - ppb) / medianPpb : 0;
    const ageMs = Date.now() - new Date(listing.listedAt).getTime();
    const ageDays = Math.max(0, ageMs / (1000 * 60 * 60 * 24));
    const freshBoost = Math.max(0, 1 - ageDays / 14) * 0.15;
    const dealScore = Number((valueBoost + freshBoost).toFixed(3));

    let whyDeal: string;
    if (ppb < medianPpb * 0.9) {
      whyDeal = `Strong value — $${Math.round(ppb)}/bed vs ~$${Math.round(medianPpb)}/bed in this filter set`;
    } else if (ageDays <= 1) {
      whyDeal = "Listed today — worth a quick look before it goes";
    } else if (ppb <= medianPpb) {
      whyDeal = `At or under the pack median ($${Math.round(medianPpb)}/bed)`;
    } else {
      whyDeal = "Matches your filters; not the cheapest per bed";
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
    if (a.rentWeekly !== b.rentWeekly) return a.rentWeekly - b.rentWeekly;
    return (
      new Date(b.listedAt).getTime() - new Date(a.listedAt).getTime()
    );
  });

  return ranked;
}
