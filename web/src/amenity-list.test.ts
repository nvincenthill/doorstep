import { describe, expect, it } from 'vitest'

import { amenityLimit, amenityListKey, defaultWalkHint } from './amenity-list'
import type { Selection } from './scoring'

const selection: Selection = {
  amenities: ['grocery', 'coffee'],
  radius: 500,
  radiusOverrides: { coffee: 250 },
  avoid: [],
  avoidRadius: 1000,
  maxCommute: null,
}

describe('amenityLimit', () => {
  it('marks an own limit', () => {
    expect(amenityLimit(selection, 'coffee')).toEqual({ text: '250 m', isOwn: true })
  })

  it('uses the default limit for the other amenities', () => {
    expect(amenityLimit(selection, 'grocery')).toEqual({ text: '500 m', isOwn: false })
  })
})

describe('amenityListKey', () => {
  it('changes with the amenities and the open row only', () => {
    expect(amenityListKey(['grocery', 'coffee'], null)).toBe(amenityListKey(['grocery', 'coffee'], null))
    expect(amenityListKey(['grocery', 'coffee'], 'coffee')).not.toBe(amenityListKey(['grocery', 'coffee'], null))
    expect(amenityListKey(['grocery'], null)).not.toBe(amenityListKey(['grocery', 'coffee'], null))
  })

  it('works with no amenities', () => {
    expect(amenityListKey([], null)).toBe('|')
  })
})

describe('defaultWalkHint', () => {
  it('says that the default is for the other rows when a row has its own limit', () => {
    expect(defaultWalkHint(selection)).toBe('The others · about 6 min')
  })

  it('gives only the time without own limits', () => {
    expect(defaultWalkHint({ ...selection, radiusOverrides: {} })).toBe('About 6 min')
  })

  it('ignores an own limit of an amenity that is not selected', () => {
    expect(defaultWalkHint({ ...selection, radiusOverrides: { gym: 300 } })).toBe('About 6 min')
  })
})
