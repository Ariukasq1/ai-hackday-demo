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
  /** Building/complex has visitor parking */
  visitorParking: boolean;
  /** Fully or partly furnished */
  furnished: boolean;
  propertyType: PropertyType;
  /** Direct listing detail URL (Domain / realestate / etc.) — not a suburb search page */
  url: string;
  imageUrl?: string;
  availableFrom?: string;
  listedAt: string;
  source: ListingSource;
}

export interface ListingFilters {
  /** Inclusive weekly rent upper bound */
  maxRent?: number;
  minBeds?: number;
  suburbs?: string[];
  propertyType?: PropertyType | "";
  /** Minimum dedicated parking spaces (1 or 2) */
  minParking?: number;
  /** Require visitor parking */
  visitorParking?: boolean;
  /** Only furnished / partly furnished */
  furnished?: boolean;
}

export interface RankedListing extends Listing {
  pricePerBed: number;
  dealScore: number;
  whyDeal: string;
}
