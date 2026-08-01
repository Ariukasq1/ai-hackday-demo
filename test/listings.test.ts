import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  normalizeAddressKey,
  asNumber,
  guessFurnished,
  guessPropertyType,
  guessVisitorParking,
} from "../src/listings/fetchHelpers.js";
import {
  isDomainDetailUrl,
  isHomelyDetailUrl,
  isListingDetailUrl,
  isReaDetailUrl,
  isSuburbSearchUrl,
} from "../src/listings/listingUrls.js";
import { paginate, parsePageParams } from "../src/listings/paginate.js";
import { bedCount, pricePerBed, rankDeals } from "../src/listings/rank.js";
import { filterListings, listSuburbs, parseFilters } from "../src/listings/store.js";
import type { Listing } from "../src/listings/types.js";

function sample(overrides: Partial<Listing> = {}): Listing {
  return {
    id: "t-1",
    title: "Test",
    address: "1/10 Test Street",
    suburb: "West End",
    postcode: "4101",
    rentWeekly: 600,
    bedrooms: 2,
    bathrooms: 1,
    parking: 0,
    visitorParking: false,
    furnished: false,
    propertyType: "apartment",
    url: "https://www.domain.com.au/1-10-test-street-west-end-qld-4101-17648083",
    listedAt: new Date().toISOString(),
    source: "seed",
    ...overrides,
  };
}

describe("listingUrls", () => {
  it("accepts Domain detail URLs and rejects suburb search URLs", () => {
    assert.equal(
      isDomainDetailUrl(
        "https://www.domain.com.au/u72-260-vulture-street-south-brisbane-qld-4101-17628198",
      ),
      true,
    );
    assert.equal(
      isSuburbSearchUrl("https://www.domain.com.au/rent/south-brisbane-qld-4101/"),
      true,
    );
    assert.equal(
      isListingDetailUrl("https://www.domain.com.au/rent/south-brisbane-qld-4101/"),
      false,
    );
  });

  it("accepts REA and Homely detail URLs", () => {
    assert.equal(
      isReaDetailUrl(
        "https://www.realestate.com.au/property-apartment-qld-south+brisbane-123456789",
      ),
      true,
    );
    assert.equal(
      isHomelyDetailUrl(
        "https://www.homely.com.au/homes/1-227-vulture-street-south-brisbane-qld-4101/13312900",
      ),
      true,
    );
  });
});

describe("filterListings", () => {
  const listings = [
    sample({ id: "a", rentWeekly: 550, bedrooms: 1, suburb: "West End" }),
    sample({ id: "b", rentWeekly: 600, bedrooms: 3, suburb: "South Brisbane" }),
    sample({ id: "c", rentWeekly: 720, bedrooms: 2, suburb: "West End" }),
  ];

  it("keeps rent at or under maxRent", () => {
    const filtered = filterListings(listings, { maxRent: 550 });
    assert.deepEqual(
      filtered.map((l) => l.id),
      ["a"],
    );
    assert.ok(filtered.every((l) => l.rentWeekly <= 550));
  });

  it("accepts budget query as maxRent alias", () => {
    const filters = parseFilters({ budget: "550" });
    assert.equal(filters.maxRent, 550);
  });

  it("filters by minBeds and suburb", () => {
    const filtered = filterListings(listings, {
      minBeds: 2,
      suburbs: ["West End"],
    });
    assert.deepEqual(
      filtered.map((l) => l.id),
      ["c"],
    );
  });

  it("parseFilters reads query strings", () => {
    const filters = parseFilters({
      maxRent: "850",
      minBeds: "1",
      suburbs: "West End,South Brisbane",
      propertyType: "apartment",
      minParking: "1",
      furnished: "true",
    });
    assert.equal(filters.maxRent, 850);
    assert.equal(filters.minBeds, 1);
    assert.deepEqual(filters.suburbs, ["West End", "South Brisbane"]);
    assert.equal(filters.propertyType, "apartment");
    assert.equal(filters.minParking, 1);
    assert.equal(filters.furnished, true);
  });

  it("filters by minParking, visitorParking, and furnished", () => {
    const pool = [
      sample({ id: "p", parking: 1, visitorParking: false, furnished: false }),
      sample({ id: "f", parking: 0, visitorParking: false, furnished: true }),
      sample({ id: "both", parking: 2, visitorParking: true, furnished: true }),
      sample({ id: "vis", parking: 0, visitorParking: true, furnished: false }),
    ];
    assert.deepEqual(
      filterListings(pool, { minParking: 1 }).map((l) => l.id).sort(),
      ["both", "p"],
    );
    assert.deepEqual(
      filterListings(pool, { minParking: 2 }).map((l) => l.id),
      ["both"],
    );
    assert.deepEqual(
      filterListings(pool, { visitorParking: true }).map((l) => l.id).sort(),
      ["both", "vis"],
    );
    assert.deepEqual(
      filterListings(pool, { furnished: true }).map((l) => l.id).sort(),
      ["both", "f"],
    );
  });
});

describe("rankDeals", () => {
  const now = Date.parse("2026-08-01T12:00:00.000Z");

  it("treats studio (0 bed) as 1 bed for $/bed", () => {
    const studio = sample({ bedrooms: 0, rentWeekly: 400 });
    assert.equal(bedCount(studio), 1);
    assert.equal(pricePerBed(studio), 400);
  });

  it("ranks lower $/bed higher on a 0–100 score", () => {
    const ranked = rankDeals(
      [
        sample({
          id: "expensive",
          rentWeekly: 900,
          bedrooms: 1,
          bathrooms: 1,
          parking: 0,
          listedAt: "2026-07-01T00:00:00.000Z",
          availableFrom: "2026-09-01",
        }),
        sample({
          id: "value",
          rentWeekly: 600,
          bedrooms: 2,
          bathrooms: 1,
          parking: 0,
          listedAt: "2026-07-01T00:00:00.000Z",
          availableFrom: "2026-09-01",
        }),
      ],
      now,
    );
    assert.equal(ranked[0]?.id, "value");
    assert.ok((ranked[0]?.dealScore ?? -1) > (ranked[1]?.dealScore ?? -1));
    for (const deal of ranked) {
      assert.ok(deal.dealScore >= 0 && deal.dealScore <= 100, String(deal.dealScore));
    }
  });

  it("boosts fresh + amenity-rich listings over stale bare ones at same rent", () => {
    const ranked = rankDeals(
      [
        sample({
          id: "stale",
          rentWeekly: 700,
          bedrooms: 2,
          bathrooms: 1,
          parking: 0,
          listedAt: "2026-07-01T00:00:00.000Z",
          availableFrom: "2026-10-01",
        }),
        sample({
          id: "fresh",
          rentWeekly: 700,
          bedrooms: 2,
          bathrooms: 2,
          parking: 1,
          listedAt: "2026-08-01T08:00:00.000Z",
          availableFrom: "2026-08-01",
        }),
      ],
      now,
    );
    assert.equal(ranked[0]?.id, "fresh");
    assert.ok((ranked[0]?.dealScore ?? 0) >= 65);
    assert.ok(
      (ranked[0]?.dealScore ?? 0) - (ranked[1]?.dealScore ?? 0) >= 20,
    );
  });
});

describe("helpers", () => {
  it("normalizeAddressKey matches unit variants", () => {
    const a = normalizeAddressKey("U72/260 Vulture Street", "South Brisbane", "4101");
    const b = normalizeAddressKey("72/260 Vulture Street", "South Brisbane", "4101");
    assert.equal(a.includes("260"), true);
    assert.equal(b.includes("vulture"), true);
  });

  it("asNumber and guessPropertyType parse common shapes", () => {
    assert.equal(asNumber("$720 per week"), 720);
    assert.equal(guessPropertyType("Townhouse"), "townhouse");
    assert.equal(guessPropertyType("Studio apartment"), "studio");
  });

  it("guessFurnished reads title wording", () => {
    assert.equal(guessFurnished("Partly furnished near Cultural Precinct"), true);
    assert.equal(guessFurnished("Unfurnished 2-bed near Valley station"), false);
    assert.equal(guessFurnished("Tidy 2-bed near James Street"), false);
  });

  it("guessVisitorParking reads feature wording", () => {
    assert.equal(guessVisitorParking("Includes visitor parking"), true);
    assert.equal(guessVisitorParking("Visitor car space available"), true);
    assert.equal(guessVisitorParking("1 secure car space"), false);
  });
});

describe("listSuburbs", () => {
  it("includes Brisbane catalog suburbs beyond seed listings", () => {
    const suburbs = listSuburbs([
      sample({ suburb: "West End" }),
      sample({ id: "x", suburb: "Customville" }),
    ]);
    assert.ok(suburbs.includes("West End"));
    assert.ok(suburbs.includes("New Farm"));
    assert.ok(suburbs.includes("Toowong"));
    assert.ok(suburbs.includes("Customville"));
  });
});

describe("paginate", () => {
  it("slices pages and reports prev/next", () => {
    const items = [1, 2, 3, 4, 5, 6, 7];
    const page1 = paginate(items, { page: 1, pageSize: 3 });
    assert.deepEqual(page1.items, [1, 2, 3]);
    assert.equal(page1.totalPages, 3);
    assert.equal(page1.hasPrev, false);
    assert.equal(page1.hasNext, true);

    const page3 = paginate(items, { page: 3, pageSize: 3 });
    assert.deepEqual(page3.items, [7]);
    assert.equal(page3.hasPrev, true);
    assert.equal(page3.hasNext, false);
  });

  it("parsePageParams clamps invalid values", () => {
    assert.deepEqual(parsePageParams({ page: "0", pageSize: "999" }), {
      page: 1,
      pageSize: 50,
    });
  });
});

describe("seed integrity", () => {
  const listingsPath = path.join(process.cwd(), "data", "listings.json");
  const listings = JSON.parse(readFileSync(listingsPath, "utf8")) as Listing[];

  it("every seed listing has a detail URL, not a suburb search", () => {
    assert.ok(listings.length >= 5);
    for (const listing of listings) {
      assert.equal(
        isListingDetailUrl(listing.url),
        true,
        `${listing.id} has non-detail url: ${listing.url}`,
      );
      assert.equal(
        isSuburbSearchUrl(listing.url),
        false,
        `${listing.id} looks like suburb search: ${listing.url}`,
      );
    }
  });

  it("has no fake Unsplash image URLs", () => {
    for (const listing of listings) {
      const image = listing.imageUrl ?? "";
      assert.equal(
        /unsplash\.com|placehold|lorem/i.test(image),
        false,
        `${listing.id} has fake imageUrl`,
      );
    }
  });

  it("has positive weekly rent and required fields", () => {
    for (const listing of listings) {
      assert.ok(listing.rentWeekly > 0, listing.id);
      assert.ok(listing.suburb, listing.id);
      assert.ok(listing.title, listing.id);
      assert.equal(typeof listing.furnished, "boolean", listing.id);
      assert.equal(typeof listing.visitorParking, "boolean", listing.id);
      assert.equal(typeof listing.parking, "number", listing.id);
    }
  });
});
