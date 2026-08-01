export type PropertyType = "apartment" | "house" | "townhouse" | "studio" | "unit";

export type ListingSource = "seed" | "domain" | "realestate";

export interface Listing {
  id: string;
  title: string;
  address?: string;
  suburb: string;
  postcode: string;
  rentWeekly: number;
  bedrooms: number;
  bathrooms: number;
  parking: number;
  propertyType: PropertyType;
  /** Direct listing detail URL (Domain / realestate / etc.) — not a suburb search page */
  url: string;
  imageUrl?: string;
  availableFrom?: string;
  listedAt: string;
  source: ListingSource;
}

export interface ListingFilters {
  maxRent?: number;
  minBeds?: number;
  suburbs?: string[];
  propertyType?: PropertyType | "";
}

export interface RankedListing extends Listing {
  pricePerBed: number;
  dealScore: number;
  whyDeal: string;
}
