import type { Listing } from "./types.js";
import {
  asNumber,
  extractJsonBlobs,
  fetchHtml,
  guessFurnished,
  guessPropertyType,
  guessVisitorParking,
} from "./fetchHelpers.js";
import { isDomainDetailUrl } from "./listingUrls.js";

const DEFAULT_SEARCH_URLS = [
  "https://www.domain.com.au/rent/brisbane-qld/?price=0-650&bedrooms=1-any&excludedeposittaken=1",
  "https://www.domain.com.au/rent/west-end-qld-4101/?price=0-650",
  "https://www.domain.com.au/rent/south-brisbane-qld-4101/?price=0-650",
  "https://www.domain.com.au/rent/fortitude-valley-qld-4006/?price=0-650",
];

export interface SourceFetchResult {
  listings: Listing[];
  errors: string[];
}

function searchUrls(): string[] {
  const fromEnv = process.env.DOMAIN_SEARCH_URL?.trim();
  if (fromEnv) return [fromEnv];
  return DEFAULT_SEARCH_URLS;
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
    asNumber((obj.priceDetails as Record<string, unknown> | undefined)?.price);

  const beds =
    asNumber(obj.bedrooms) ??
    asNumber(obj.beds) ??
    asNumber((obj.features as Record<string, unknown> | undefined)?.bedrooms);

  const suburb =
    (typeof obj.suburb === "string" && obj.suburb) ||
    (typeof (obj.addressLevels as Record<string, unknown> | undefined)
      ?.suburb === "string" &&
      String((obj.addressLevels as Record<string, unknown>).suburb)) ||
    (typeof (obj.address as Record<string, unknown> | undefined)?.suburb ===
      "string" &&
      String((obj.address as Record<string, unknown>).suburb)) ||
    "";

  const listingUrl =
    (typeof obj.url === "string" && obj.url) ||
    (typeof obj.listingUrl === "string" && obj.listingUrl) ||
    (typeof obj.slug === "string" && obj.slug
      ? `https://www.domain.com.au/${obj.slug}`
      : "");

  const idRaw =
    obj.id ?? obj.listingId ?? obj.propertyId ?? obj.advertId ?? listingUrl;

  const urlCandidate = listingUrl.startsWith("http")
    ? listingUrl
    : listingUrl
      ? `https://www.domain.com.au${listingUrl.startsWith("/") ? "" : "/"}${listingUrl}`
      : "";

  if (
    price &&
    price > 50 &&
    price < 5000 &&
    suburb &&
    isDomainDetailUrl(urlCandidate) &&
    idRaw !== undefined
  ) {
    const id = `domain-${String(idRaw)}`;
    if (!seen.has(id)) {
      seen.add(id);
      const baths =
        asNumber(obj.bathrooms) ??
        asNumber(obj.baths) ??
        asNumber(
          (obj.features as Record<string, unknown> | undefined)?.bathrooms,
        ) ??
        1;
      const parking =
        asNumber(obj.carspaces) ??
        asNumber(obj.parking) ??
        asNumber(
          (obj.features as Record<string, unknown> | undefined)?.parking,
        ) ??
        0;
      const postcode =
        (typeof obj.postcode === "string" && obj.postcode) ||
        (typeof (obj.addressLevels as Record<string, unknown> | undefined)
          ?.postcode === "string" &&
          String((obj.addressLevels as Record<string, unknown>).postcode)) ||
        "";
      const title =
        (typeof obj.headline === "string" && obj.headline) ||
        (typeof obj.title === "string" && obj.title) ||
        `${beds ?? "?"} bed in ${suburb}`;

      const street =
        (typeof obj.street === "string" && obj.street) ||
        (typeof (obj.address as Record<string, unknown> | undefined)
          ?.displayAddress === "string" &&
          String(
            (obj.address as Record<string, unknown>).displayAddress,
          )) ||
        (typeof obj.displayAddress === "string" && obj.displayAddress) ||
        undefined;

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
            : typeof obj.type === "string"
              ? obj.type
              : undefined,
        ),
        url: urlCandidate,
        imageUrl:
          typeof obj.imageUrl === "string"
            ? obj.imageUrl
            : typeof obj.thumbnail === "string"
              ? obj.thumbnail
              : undefined,
        availableFrom:
          typeof obj.dateAvailable === "string"
            ? obj.dateAvailable
            : typeof obj.availableFrom === "string"
              ? obj.availableFrom
              : undefined,
        listedAt: new Date().toISOString(),
        source: "domain",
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
  return found;
}

/** Best-effort Domain collect — does not write cache. */
export async function collectDomainListings(): Promise<SourceFetchResult> {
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
