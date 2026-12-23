import { describe, expect, it } from 'vitest'

import { AMENITIES, AMENITY_GROUPS, isAmenity, toggleAmenity } from './amenities'

describe('toggleAmenity', () => {
  it('adds an amenity in the canonical order', () => {
    expect(toggleAmenity(['coffee', 'grocery'], 'park')).toEqual(['grocery', 'park', 'coffee'])
  })

  it('removes a selected amenity', () => {
    expect(toggleAmenity(['grocery', 'park'], 'park')).toEqual(['grocery'])
  })

  it('works from an empty selection', () => {
    expect(toggleAmenity([], 'library')).toEqual(['library'])
  })
})

describe('isAmenity', () => {
  it('accepts known amenities only', () => {
    expect(isAmenity('gym')).toBe(true)
    expect(isAmenity('school')).toBe(false)
    expect(isAmenity(null)).toBe(false)
  })
})

describe('AMENITY_GROUPS', () => {
  it('holds each amenity one time, in data order', () => {
    expect(AMENITY_GROUPS.flatMap((group) => group.amenities)).toEqual([...AMENITIES])
  })
})
