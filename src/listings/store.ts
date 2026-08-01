import { promises as fs } from "node:fs";
import path from "node:path";
import type { Listing } from "./types.js";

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

export {
  filterListings,
  listSuburbs,
  parseFilters,
  searchParamsToQuery,
} from "./query.js";
