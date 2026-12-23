import type { Bounds } from './hex-viewport'

export type ListingType = 'rent' | 'sale'

const LISTING_PATHS: Readonly<Record<ListingType, string>> = {
  rent: 'for_rent',
  sale: 'for_sale',
}

// Zillow does not document this URL format, so it can change without notice.
export function zillowUrl(bounds: Bounds, listingType: ListingType): string {
  const { west, south, east, north } = bounds
  const url = new URL(`https://www.zillow.com/homes/${LISTING_PATHS[listingType]}/`)
  url.searchParams.set('searchQueryState', JSON.stringify({ isMapVisible: true, mapBounds: { west, east, south, north } }))
  return url.href
}

// Zillow search pages take the address in the path, with dashes for spaces.
// An unknown address falls back to a search near it, so a wrong match is
// harmless. Doorstep has only US addresses in California.
export function zillowAddressUrl(address: string): string {
  const slug = `${address}, CA`.trim().replace(/\s+/g, '-')
  return `https://www.zillow.com/homes/${encodeURIComponent(slug).replaceAll('%2C', ',')}_rb/`
}
