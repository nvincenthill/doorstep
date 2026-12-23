import { describe, expect, it } from 'vitest'

import type { Selection } from './scoring'
import { AVOID_PAIRS, selectAmenity, selectAvoidType, setAmenityRadius } from './selection'

const empty: Selection = { amenities: [], radius: 500, radiusOverrides: {}, avoid: [], avoidRadius: 1000, maxCommute: null }

describe('selectAmenity', () => {
  it('toggles the amenity and keeps the other avoid types', () => {
    const next = selectAmenity({ ...empty, avoid: ['airport'] }, 'gym')
    expect(next).toEqual({ ...empty, amenities: ['gym'], avoid: ['airport'] })
    expect(selectAmenity(next, 'gym').amenities).toEqual([])
  })

  it('clears the paired avoid type', () => {
    expect(selectAmenity({ ...empty, avoid: ['school'] }, 'high_school')).toEqual({ ...empty, amenities: ['high_school'] })
    expect(selectAmenity({ ...empty, avoid: ['nightlife', 'airport'] }, 'bar').avoid).toEqual(['airport'])
  })

  it('keeps an avoid type with no pair', () => {
    expect(selectAmenity({ ...empty, avoid: ['school'] }, 'restaurant').avoid).toEqual(['school'])
  })
})

describe('selectAvoidType', () => {
  it('toggles the type and keeps the amenities', () => {
    const next = selectAvoidType({ ...empty, amenities: ['gym'] }, 'freeway')
    expect(next).toEqual({ ...empty, amenities: ['gym'], avoid: ['freeway'] })
    expect(selectAvoidType(next, 'freeway').avoid).toEqual([])
  })

  it('clears both school amenities', () => {
    const selection = { ...empty, amenities: ['elementary_school', 'gym', 'high_school'] as const }
    expect(selectAvoidType(selection, 'school')).toEqual({ ...empty, amenities: ['gym'], avoid: ['school'] })
  })

  it('clears bar for nightlife', () => {
    expect(selectAvoidType({ ...empty, amenities: ['bar'] }, 'nightlife').amenities).toEqual([])
  })
})

describe('AVOID_PAIRS', () => {
  it('pairs only amenities that are also places to avoid', () => {
    expect(Object.keys(AVOID_PAIRS).sort()).toEqual(['bar', 'elementary_school', 'high_school'])
  })
})

describe('setAmenityRadius', () => {
  const withGym = { ...empty, amenities: ['gym'] as const }

  it('sets and clears a limit for one amenity', () => {
    const strict = setAmenityRadius(withGym, 'gym', 300)
    expect(strict.radiusOverrides).toEqual({ gym: 300 })
    expect(setAmenityRadius(strict, 'gym', null).radiusOverrides).toEqual({})
  })

  it('stores no limit that equals the default', () => {
    expect(setAmenityRadius(withGym, 'gym', 500).radiusOverrides).toEqual({})
  })

  it('forgets the limit when the amenity is removed', () => {
    const strict = setAmenityRadius(withGym, 'gym', 300)
    expect(selectAmenity(strict, 'gym').radiusOverrides).toEqual({})
    expect(selectAmenity(strict, 'park').radiusOverrides).toEqual({ gym: 300 })
  })
})
