import { collectDomainListings } from "./domainRefresh.js";
import { normalizeAddressKey } from "./fetchHelpers.js";
import { collectReaListings } from "./reaRefresh.js";
import { readListings, writeListings, writeMeta } from "./store.js";
import type { Listing } from "./types.js";

export interface RefreshResult {
  ok: boolean;
  added: number;
  total: number;
  source: string;
  message: string;
  domainCount: number;
  reaCount: number;
}

function mergeListings(
  existing: Listing[],
  fetched: Listing[],
): Listing[] {
  const byId = new Map<string, Listing>();
  const byAddress = new Map<string, string>(); // addressKey -> id

  for (const listing of existing) {
    byId.set(listing.id, listing);
    const key = normalizeAddressKey(
      listing.address,
      listing.suburb,
      listing.postcode,
    );
    if (key) byAddress.set(key, listing.id);
  }

  for (const listing of fetched) {
    const key = normalizeAddressKey(
      listing.address,
      listing.suburb,
      listing.postcode,
    );
    const existingId = key ? byAddress.get(key) : undefined;
    const previous = existingId ? byId.get(existingId) : undefined;

    if (previous?.source === "seed" || previous) {
      // Prefer live fetched price/url over stale seed when address matches.
      const merged: Listing = {
        ...previous,
        ...listing,
        id: previous.source === "seed" ? previous.id : listing.id,
        // Keep a stable id for seeds so UI deep links still work.
        title: listing.title || previous.title,
        address: listing.address || previous.address,
        rentWeekly: listing.rentWeekly,
        url: listing.url,
        source: listing.source,
        listedAt: listing.listedAt,
        // Keep known furnished/visitor flags if refresh couldn't detect them.
        furnished: listing.furnished || previous.furnished,
        visitorParking: listing.visitorParking || previous.visitorParking,
      };
      byId.delete(previous.id);
      byId.set(merged.id, merged);
      if (key) byAddress.set(key, merged.id);
    } else {
      byId.set(listing.id, listing);
      if (key) byAddress.set(key, listing.id);
    }
  }

  return [...byId.values()];
}

/** Fetch Domain + realestate.com.au and merge into cache (soft-fail). */
export async function refreshAllListings(): Promise<RefreshResult> {
  const existing = await readListings();
  const [domainResult, reaResult] = await Promise.all([
    collectDomainListings(),
    collectReaListings(),
  ]);

  const fetched = [...domainResult.listings, ...reaResult.listings];
  const domainCount = domainResult.listings.length;
  const reaCount = reaResult.listings.length;

  if (fetched.length === 0) {
    const domainErr = domainResult.errors[0];
    const reaErr = reaResult.errors[0];
    const message = `Domain + REA refresh failed; kept cache.${
      domainErr ? ` Domain: ${domainErr}.` : ""
    }${reaErr ? ` REA: ${reaErr}.` : ""}`;
    await writeMeta({
      lastRefreshedAt: new Date().toISOString(),
      lastRefreshSource: "cache",
      lastRefreshMessage: message,
    });
    return {
      ok: false,
      added: 0,
      total: existing.length,
      source: "cache",
      domainCount: 0,
      reaCount: 0,
      message,
    };
  }

  const merged = mergeListings(existing, fetched);
  await writeListings(merged);

  const parts = [
    `Domain: ${domainCount}`,
    `REA: ${reaCount}`,
    `total: ${merged.length}`,
  ];
  if (domainResult.errors[0]) {
    parts.push(`Domain note: ${domainResult.errors[0]}`);
  }
  if (reaResult.errors[0]) {
    parts.push(`REA note: ${reaResult.errors[0]}`);
  }

  const message = `Merged live listings (${parts.join(", ")}).`;
  await writeMeta({
    lastRefreshedAt: new Date().toISOString(),
    lastRefreshSource: "domain+realestate",
    lastRefreshMessage: message,
  });

  return {
    ok: true,
    added: fetched.length,
    total: merged.length,
    source: "domain+realestate",
    domainCount,
    reaCount,
    message,
  };
}
