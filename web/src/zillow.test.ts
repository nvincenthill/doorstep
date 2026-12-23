import { describe, expect, it } from 'vitest'

import { zillowUrl } from './zillow'

const bounds = { west: -122.422386, south: 37.760245, east: -122.420694, north: 37.761586 }

describe('zillowUrl', () => {
  it.each([
    ['rent', '/homes/for_rent/'],
    ['sale', '/homes/for_sale/'],
  ] as const)('uses the Zillow path for %s', (listingType, path) => {
    const url = new URL(zillowUrl(bounds, listingType))
    expect(url.origin).toBe('https://www.zillow.com')
    expect(url.pathname).toBe(path)
  })

  it('keeps the bounds in the encoded search state', () => {
    const state: unknown = JSON.parse(new URL(zillowUrl(bounds, 'rent')).searchParams.get('searchQueryState') ?? '')
    expect(state).toEqual({ isMapVisible: true, mapBounds: bounds })
  })

  it('escapes the JSON, so the link has no raw quotes or braces', () => {
    expect(zillowUrl(bounds, 'sale')).not.toMatch(/["{}]/)
  })
})
