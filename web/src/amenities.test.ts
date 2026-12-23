import { describe, expect, it } from 'vitest'

import { isAmenity, toggleAmenity } from './amenities'

describe('toggleAmenity', () => {
  it('adds an amenity in the canonical order', () => {
    expect(toggleAmenity(['park', 'grocery'], 'coffee')).toEqual(['grocery', 'coffee', 'park'])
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
    expect(isAmenity('bar')).toBe(false)
    expect(isAmenity(null)).toBe(false)
  })
})
