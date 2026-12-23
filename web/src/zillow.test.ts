import { describe, expect, it } from 'vitest'

import { zillowAddressUrl, zillowUrl } from './zillow'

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

describe('zillowAddressUrl', () => {
  it('puts the address in the path with dashes', () => {
    expect(zillowAddressUrl('3246 21st St, San Francisco')).toBe(
      'https://www.zillow.com/homes/3246-21st-St,-San-Francisco,-CA_rb/',
    )
  })

  it('encodes characters that are not safe in a path', () => {
    expect(zillowAddressUrl('12 A/B St #3')).toBe('https://www.zillow.com/homes/12-A%2FB-St-%233,-CA_rb/')
  })
})
