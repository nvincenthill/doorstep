import { describe, expect, it } from 'vitest'

import type { Place } from './data'
import { findNearest, groupPlacesByAmenity } from './nearest'

const places: Place[] = [
  { name: 'Far Cafe', amenity: 'coffee', lon: -122.0, lat: 37.01 },
  { name: 'Near Cafe', amenity: 'coffee', lon: -122.0, lat: 37.001 },
  { name: 'Gym', amenity: 'gym', lon: -122.0, lat: 37.0 },
]

describe('groupPlacesByAmenity', () => {
  it('puts each place under its amenity', () => {
    const groups = groupPlacesByAmenity(places)
    expect(groups.get('coffee')?.map((place) => place.name)).toEqual(['Far Cafe', 'Near Cafe'])
    expect(groups.get('gym')).toHaveLength(1)
  })

  it('has an empty list for an amenity with no places', () => {
    expect(groupPlacesByAmenity(places).get('library')).toEqual([])
  })
})

describe('findNearest', () => {
  it('returns the closest place and its distance', () => {
    const coffee = places.filter((place) => place.amenity === 'coffee')
    const nearest = findNearest(coffee, -122.0, 37.0)
    expect(nearest?.place.name).toBe('Near Cafe')
    expect(nearest?.distance).toBeCloseTo(110.5, 0)
  })

  it('returns null for an empty list', () => {
    expect(findNearest([], -122.0, 37.0)).toBeNull()
  })
})
