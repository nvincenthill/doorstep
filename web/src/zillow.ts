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
