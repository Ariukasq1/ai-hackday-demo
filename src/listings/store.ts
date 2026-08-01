import { promises as fs } from "node:fs";
import path from "node:path";
import type { Listing, ListingFilters, PropertyType } from "./types.js";

const DATA_PATH = path.join(process.cwd(), "data", "listings.json");
const META_PATH = path.join(process.cwd(), "data", "meta.json");

export interface ListingsMeta {
  lastRefreshedAt: string | null;
  lastRefreshSource?: string;
  lastRefreshMessage?: string;
}

export async function readListings(): Promise<Listing[]> {
  const raw = await fs.readFile(DATA_PATH, "utf8");
  return JSON.parse(raw) as Listing[];
}

export async function writeListings(listings: Listing[]): Promise<void> {
  await fs.writeFile(DATA_PATH, `${JSON.stringify(listings, null, 2)}\n`, "utf8");
}

export async function readMeta(): Promise<ListingsMeta> {
  try {
    const raw = await fs.readFile(META_PATH, "utf8");
    return JSON.parse(raw) as ListingsMeta;
  } catch {
    const stat = await fs.stat(DATA_PATH);
    return { lastRefreshedAt: stat.mtime.toISOString() };
  }
}

export async function writeMeta(meta: ListingsMeta): Promise<void> {
  await fs.writeFile(META_PATH, `${JSON.stringify(meta, null, 2)}\n`, "utf8");
}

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

    return true;
  });
}

export function parseFilters(query: Record<string, unknown>): ListingFilters {
  const maxRentRaw = query.maxRent;
  const minBedsRaw = query.minBeds;
  const suburbsRaw = query.suburbs;
  const propertyTypeRaw = query.propertyType;

  const maxRent =
    maxRentRaw !== undefined && String(maxRentRaw).length > 0
      ? Number(maxRentRaw)
      : undefined;
  const minBeds =
    minBedsRaw !== undefined && String(minBedsRaw).length > 0
      ? Number(minBedsRaw)
      : undefined;

  let suburbs: string[] | undefined;
  if (typeof suburbsRaw === "string" && suburbsRaw.trim()) {
    suburbs = suburbsRaw.split(",").map((s) => s.trim()).filter(Boolean);
  }

  const propertyType =
    typeof propertyTypeRaw === "string" && propertyTypeRaw.trim()
      ? (propertyTypeRaw.trim() as PropertyType)
      : "";

  return {
    maxRent: Number.isFinite(maxRent) ? maxRent : undefined,
    minBeds: Number.isFinite(minBeds) ? minBeds : undefined,
    suburbs,
    propertyType,
  };
}

export function listSuburbs(listings: Listing[]): string[] {
  return [...new Set(listings.map((l) => l.suburb))].sort((a, b) =>
    a.localeCompare(b),
  );
}
