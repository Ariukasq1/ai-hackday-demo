import type { Listing, ListingFilters, PropertyType } from "./types.js";
import { BRISBANE_SUBURBS } from "./suburbs.js";

export function filterListings(
  listings: Listing[],
  filters: ListingFilters,
): Listing[] {
  return listings.filter((listing) => {
    if (
      filters.maxRent !== undefined &&
      listing.rentWeekly > filters.maxRent
    ) {
      return false;
    }

    if (
      filters.minBeds !== undefined &&
      listing.bedrooms < filters.minBeds
    ) {
      return false;
    }

    if (filters.suburbs && filters.suburbs.length > 0) {
      const wanted = new Set(
        filters.suburbs.map((s) => s.trim().toLowerCase()).filter(Boolean),
      );
      if (!wanted.has(listing.suburb.toLowerCase())) return false;
    }

    if (filters.propertyType) {
      if (listing.propertyType !== filters.propertyType) return false;
    }

    if (
      filters.minParking !== undefined &&
      listing.parking < filters.minParking
    ) {
      return false;
    }

    if (filters.visitorParking && !listing.visitorParking) return false;

    if (filters.furnished && !listing.furnished) return false;

    return true;
  });
}

function parseBoolFlag(raw: unknown): boolean | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return undefined;
  }
  const s = String(raw).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(s)) return true;
  return undefined;
}

function parseNumberParam(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function parseFilters(query: Record<string, unknown>): ListingFilters {
  // Prefer `maxRent`; accept `budget` as alias from the brief ±$100 UI.
  const maxRent =
    parseNumberParam(query.maxRent) ?? parseNumberParam(query.budget);
  const minBeds = parseNumberParam(query.minBeds);
  const minParkingRaw = parseNumberParam(query.minParking);
  const minParking =
    minParkingRaw === 1 || minParkingRaw === 2 ? minParkingRaw : undefined;

  let suburbs: string[] | undefined;
  const suburbsRaw = query.suburbs;
  if (typeof suburbsRaw === "string" && suburbsRaw.trim()) {
    suburbs = suburbsRaw.split(",").map((s) => s.trim()).filter(Boolean);
  }

  const propertyTypeRaw = query.propertyType;
  const propertyType =
    typeof propertyTypeRaw === "string" && propertyTypeRaw.trim()
      ? (propertyTypeRaw.trim() as PropertyType)
      : "";

  return {
    maxRent,
    minBeds,
    suburbs,
    propertyType,
    minParking,
    visitorParking: parseBoolFlag(query.visitorParking),
    furnished: parseBoolFlag(query.furnished),
  };
}

export function listSuburbs(listings: Listing[]): string[] {
  const fromListings = listings.map((l) => l.suburb);
  return [...new Set([...BRISBANE_SUBURBS, ...fromListings])].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function searchParamsToQuery(
  searchParams: URLSearchParams,
): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  for (const [key, value] of searchParams.entries()) {
    query[key] = value;
  }
  return query;
}
