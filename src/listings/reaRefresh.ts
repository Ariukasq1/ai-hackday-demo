import type { Listing } from "./types.js";
import type { SourceFetchResult } from "./domainRefresh.js";
import {
  asNumber,
  extractJsonBlobs,
  fetchHtml,
  guessFurnished,
  guessPropertyType,
  guessVisitorParking,
} from "./fetchHelpers.js";
import { isReaDetailUrl } from "./listingUrls.js";

const DEFAULT_SEARCH_URLS = [
  "https://www.realestate.com.au/qld/south-brisbane-4101/rent/",
  "https://www.realestate.com.au/qld/west-end-4101/rent/",
  "https://www.realestate.com.au/qld/fortitude-valley-4006/rent/",
  "https://www.realestate.com.au/qld/brisbane-4000/rent/",
];

function searchUrls(): string[] {
  const fromEnv = process.env.REA_SEARCH_URL?.trim();
  if (fromEnv) return [fromEnv];
  return DEFAULT_SEARCH_URLS;
}

function absolutizeReaUrl(raw: string): string {
  if (raw.startsWith("http")) return raw.split("?")[0] ?? raw;
  if (raw.startsWith("/")) {
    return `https://www.realestate.com.au${raw.split("?")[0]}`;
  }
  return `https://www.realestate.com.au/${raw.split("?")[0]}`;
}

function walkCollectListings(node: unknown, out: Listing[], seen: Set<string>) {
  if (!node || typeof node !== "object") return;

  if (Array.isArray(node)) {
    for (const item of node) walkCollectListings(item, out, seen);
    return;
  }

  const obj = node as Record<string, unknown>;

  const price =
    asNumber(obj.price) ??
    asNumber(obj.pricePerWeek) ??
    asNumber(obj.rentalPrice) ??
    asNumber((obj.priceDetails as Record<string, unknown> | undefined)?.price) ??
    asNumber(
      (obj.listing as Record<string, unknown> | undefined)?.price,
    );

  const beds =
    asNumber(obj.bedrooms) ??
    asNumber(obj.beds) ??
    asNumber(obj.bedroomCount) ??
    asNumber((obj.generalFeatures as Record<string, unknown> | undefined)?.bedrooms) ??
    asNumber((obj.features as Record<string, unknown> | undefined)?.bedrooms);

  const suburb =
    (typeof obj.suburb === "string" && obj.suburb) ||
    (typeof (obj.address as Record<string, unknown> | undefined)?.suburb ===
      "string" &&
      String((obj.address as Record<string, unknown>).suburb)) ||
    (typeof obj.locality === "string" && obj.locality) ||
    "";

  const listingUrlRaw =
    (typeof obj.trackingUrl === "string" && obj.trackingUrl) ||
    (typeof obj.url === "string" && obj.url) ||
    (typeof obj.listingUrl === "string" && obj.listingUrl) ||
    (typeof obj.canonicalUrl === "string" && obj.canonicalUrl) ||
    (typeof obj.prettyUrl === "string" && obj.prettyUrl) ||
    "";

  const urlCandidate = listingUrlRaw ? absolutizeReaUrl(listingUrlRaw) : "";
  const idRaw =
    obj.listingId ??
    obj.id ??
    obj.propertyId ??
    obj.residentialPropertyId ??
    urlCandidate;

  if (
    price &&
    price > 50 &&
    price < 5000 &&
    suburb &&
    isReaDetailUrl(urlCandidate) &&
    idRaw !== undefined
  ) {
    const id = `rea-${String(idRaw)}`;
    if (!seen.has(id)) {
      seen.add(id);
      const baths =
        asNumber(obj.bathrooms) ??
        asNumber(obj.baths) ??
        asNumber(obj.bathroomCount) ??
        asNumber(
          (obj.generalFeatures as Record<string, unknown> | undefined)
            ?.bathrooms,
        ) ??
        1;
      const parking =
        asNumber(obj.carspaces) ??
        asNumber(obj.parking) ??
        asNumber(obj.carSpaces) ??
        asNumber(
          (obj.generalFeatures as Record<string, unknown> | undefined)?.parking,
        ) ??
        0;
      const postcode =
        (typeof obj.postcode === "string" && obj.postcode) ||
        (typeof (obj.address as Record<string, unknown> | undefined)
          ?.postcode === "string" &&
          String((obj.address as Record<string, unknown>).postcode)) ||
        "";
      const street =
        (typeof obj.streetAddress === "string" && obj.streetAddress) ||
        (typeof obj.shortAddress === "string" && obj.shortAddress) ||
        (typeof (obj.address as Record<string, unknown> | undefined)
          ?.streetAddress === "string" &&
          String((obj.address as Record<string, unknown>).streetAddress)) ||
        (typeof obj.displayAddress === "string" && obj.displayAddress) ||
        undefined;
      const title =
        (typeof obj.headline === "string" && obj.headline) ||
        (typeof obj.title === "string" && obj.title) ||
        (street ? `${street}, ${suburb}` : `${beds ?? "?"} bed in ${suburb}`);

      const featureText =
        typeof obj.features === "string"
          ? obj.features
          : Array.isArray(obj.features)
            ? obj.features.map(String).join(" ")
            : undefined;

      out.push({
        id,
        title,
        address: street,
        suburb,
        postcode,
        rentWeekly: Math.round(price),
        bedrooms: beds ?? 1,
        bathrooms: baths,
        parking,
        visitorParking: guessVisitorParking(title, featureText, street),
        furnished: guessFurnished(title, featureText, street),
        propertyType: guessPropertyType(
          typeof obj.propertyType === "string"
            ? obj.propertyType
            : typeof obj.channel === "string"
              ? obj.channel
              : typeof obj.type === "string"
                ? obj.type
                : undefined,
        ),
        url: urlCandidate,
        imageUrl:
          typeof obj.mainImageUrl === "string"
            ? obj.mainImageUrl
            : typeof obj.imageUrl === "string"
              ? obj.imageUrl
              : typeof obj.thumbnail === "string"
                ? obj.thumbnail
                : undefined,
        availableFrom:
          typeof obj.availableDate === "string"
            ? obj.availableDate
            : typeof obj.dateAvailable === "string"
              ? obj.dateAvailable
              : undefined,
        listedAt: new Date().toISOString(),
        source: "realestate",
      });
    }
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") {
      walkCollectListings(value, out, seen);
    }
  }
}

async function fetchListingsFromUrl(url: string): Promise<Listing[]> {
  const html = await fetchHtml(url);
  const blobs = extractJsonBlobs(html);
  const found: Listing[] = [];
  const seen = new Set<string>();
  for (const blob of blobs) {
    walkCollectListings(blob, found, seen);
  }

  // Also try common REA bootstrap assignment patterns.
  const bootMatches = html.matchAll(
    /(?:window\.__INITIAL_STATE__|window\.__APP_STATE__|window\.ArgonautExchange)\s*=\s*(\{[\s\S]*?\});/g,
  );
  for (const match of bootMatches) {
    const body = match[1];
    if (!body) continue;
    try {
      walkCollectListings(JSON.parse(body), found, seen);
    } catch {
      // ignore
    }
  }

  return found;
}

/** Best-effort realestate.com.au collect — does not write cache. */
export async function collectReaListings(): Promise<SourceFetchResult> {
  const urls = searchUrls();
  const collected: Listing[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];

  for (const url of urls) {
    try {
      const batch = await fetchListingsFromUrl(url);
      for (const listing of batch) {
        if (!seen.has(listing.id)) {
          seen.add(listing.id);
          collected.push(listing);
        }
      }
    } catch (err) {
      errors.push(
        `${url}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return { listings: collected, errors };
}
