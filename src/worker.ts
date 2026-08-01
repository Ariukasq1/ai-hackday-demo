import { paginate, parsePageParams } from "./listings/paginate.js";
import {
  filterListings,
  listSuburbs,
  parseFilters,
  searchParamsToQuery,
} from "./listings/query.js";
import { rankDeals } from "./listings/rank.js";
import { INNER_BRISBANE_SUBURBS } from "./listings/suburbs.js";
import type { Listing } from "./listings/types.js";

export interface WorkerEnv {
  ASSETS: Fetcher;
}

async function readJsonAsset<T>(
  env: WorkerEnv,
  requestUrl: string,
  assetPath: string,
): Promise<T> {
  const assetUrl = new URL(assetPath, requestUrl);
  const res = await env.ASSETS.fetch(assetUrl);
  if (!res.ok) {
    throw new Error(`Missing asset ${assetPath} (${res.status})`);
  }
  return (await res.json()) as T;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function handleApi(
  request: Request,
  env: WorkerEnv,
  url: URL,
): Promise<Response> {
  const listings = await readJsonAsset<Listing[]>(
    env,
    request.url,
    "/data/listings.json",
  );
  const meta = await readJsonAsset<{
    lastRefreshedAt?: string | null;
    lastRefreshSource?: string;
    lastRefreshMessage?: string;
  }>(env, request.url, "/data/meta.json").catch(() => ({
    lastRefreshedAt: null,
  }));

  if (url.pathname === "/api/meta") {
    return json({
      brand: "RentLens",
      city: "Brisbane",
      suburbs: listSuburbs(listings),
      innerSuburbs: [...INNER_BRISBANE_SUBURBS],
      propertyTypes: ["apartment", "house", "townhouse", "studio", "unit"],
      count: listings.length,
      lastRefreshedAt: meta.lastRefreshedAt ?? null,
      lastRefreshSource: meta.lastRefreshSource ?? "seed",
      lastRefreshMessage:
        meta.lastRefreshMessage ??
        "Cloudflare Worker serving seed listings from static assets.",
    });
  }

  if (url.pathname === "/api/listings") {
    const filters = parseFilters(searchParamsToQuery(url.searchParams));
    const filtered = filterListings(listings, filters);
    return json({ count: filtered.length, listings: filtered });
  }

  const listingMatch = url.pathname.match(/^\/api\/listings\/([^/]+)$/);
  if (listingMatch) {
    const id = decodeURIComponent(listingMatch[1] ?? "");
    const listing = listings.find((item) => item.id === id);
    if (!listing) return json({ error: "Listing not found" }, 404);
    const ranked = rankDeals(listings).find((item) => item.id === listing.id);
    return json({ listing: ranked ?? listing });
  }

  if (url.pathname === "/api/deals/today") {
    const query = searchParamsToQuery(url.searchParams);
    const filters = parseFilters(query);
    const pageParams = parsePageParams(query);
    const filtered = filterListings(listings, filters);
    const ranked = rankDeals(filtered);
    const page = paginate(ranked, pageParams);
    return json({
      count: page.total,
      page: page.page,
      pageSize: page.pageSize,
      totalPages: page.totalPages,
      hasPrev: page.hasPrev,
      hasNext: page.hasNext,
      generatedAt: new Date().toISOString(),
      deals: page.items,
    });
  }

  if (url.pathname === "/api/refresh" && request.method === "POST") {
    return json(
      {
        ok: false,
        added: 0,
        total: listings.length,
        source: "cache",
        domainCount: 0,
        reaCount: 0,
        message:
          "Refresh is unavailable on Cloudflare Workers — seed cache only.",
      },
      501,
    );
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return json({ status: "healthy", runtime: "cloudflare-worker" });
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return json(
          {
            error: err instanceof Error ? err.message : "API error",
          },
          500,
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
