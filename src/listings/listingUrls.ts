/** Domain detail pages end with a numeric listing id, not a suburb search path. */
export function isDomainDetailUrl(url: string): boolean {
  return /domain\.com\.au\/.+-\d{6,}\/?$/i.test(url.trim());
}

/** realestate.com.au property detail slug pattern. */
export function isReaDetailUrl(url: string): boolean {
  return /realestate\.com\.au\/property-[a-z0-9+.-]+-\d{6,}/i.test(url.trim());
}

/** Homely (and similar) listing detail pages used when Domain price was stale. */
export function isHomelyDetailUrl(url: string): boolean {
  return /homely\.com\.au\/homes\/.+\/\d+/i.test(url.trim());
}

/** Acceptable external detail URLs for RentLens cards. */
export function isListingDetailUrl(url: string): boolean {
  return (
    isDomainDetailUrl(url) || isReaDetailUrl(url) || isHomelyDetailUrl(url)
  );
}

/** Suburb/search pages that must never be used as listing.url. */
export function isSuburbSearchUrl(url: string): boolean {
  const u = url.toLowerCase();
  if (isListingDetailUrl(url)) return false;
  return (
    /domain\.com\.au\/rent\/[^/]+\/?$/i.test(u) ||
    /realestate\.com\.au\/qld\/[^/]+\/rent\/?$/i.test(u) ||
    /realestate\.com\.au\/rent\/[^/]+\/?$/i.test(u)
  );
}
