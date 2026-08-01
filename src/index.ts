import express, { type Request, type Response } from "express";
import path from "node:path";
import { paginate, parsePageParams } from "./listings/paginate.js";
import { rankDeals } from "./listings/rank.js";
import { refreshAllListings } from "./listings/refresh.js";
import {
  filterListings,
  listSuburbs,
  parseFilters,
  readListings,
  readMeta,
} from "./listings/store.js";
import { INNER_BRISBANE_SUBURBS } from "./listings/suburbs.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "healthy" });
});

app.get("/api/meta", async (_req: Request, res: Response) => {
  try {
    const listings = await readListings();
    const meta = await readMeta();
    res.json({
      brand: "RentLens",
      city: "Brisbane",
      suburbs: listSuburbs(listings),
      innerSuburbs: [...INNER_BRISBANE_SUBURBS],
      propertyTypes: [
        "apartment",
        "house",
        "townhouse",
        "studio",
        "unit",
      ],
      count: listings.length,
      lastRefreshedAt: meta.lastRefreshedAt,
      lastRefreshSource: meta.lastRefreshSource ?? null,
      lastRefreshMessage: meta.lastRefreshMessage ?? null,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load meta",
    });
  }
});

app.get("/api/listings", async (req: Request, res: Response) => {
  try {
    const filters = parseFilters(req.query as Record<string, unknown>);
    const listings = filterListings(await readListings(), filters);
    res.json({ count: listings.length, listings });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load listings",
    });
  }
});

app.get("/api/listings/:id", async (req: Request, res: Response) => {
  try {
    const listings = await readListings();
    const listing = listings.find((item) => item.id === req.params.id);
    if (!listing) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    // Score against the full set so detail matches the deals list.
    const ranked = rankDeals(listings).find((item) => item.id === listing.id);
    res.json({ listing: ranked ?? listing });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load listing",
    });
  }
});

app.get("/api/deals/today", async (req: Request, res: Response) => {
  try {
    const query = req.query as Record<string, unknown>;
    const filters = parseFilters(query);
    const pageParams = parsePageParams(query);
    const filtered = filterListings(await readListings(), filters);
    const ranked = rankDeals(filtered);
    const page = paginate(ranked, pageParams);
    res.json({
      count: page.total,
      page: page.page,
      pageSize: page.pageSize,
      totalPages: page.totalPages,
      hasPrev: page.hasPrev,
      hasNext: page.hasNext,
      generatedAt: new Date().toISOString(),
      deals: page.items,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to rank deals",
    });
  }
});

app.post("/api/refresh", async (_req: Request, res: Response) => {
  try {
    const result = await refreshAllListings();
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      added: 0,
      total: 0,
      source: "cache",
      domainCount: 0,
      reaCount: 0,
      message: err instanceof Error ? err.message : "Refresh failed",
    });
  }
});

app.use(express.static(path.join(process.cwd(), "public")));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`RentLens running at http://0.0.0.0:${PORT}`);
});
