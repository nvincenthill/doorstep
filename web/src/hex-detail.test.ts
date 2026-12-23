import { describe, expect, it } from 'vitest'

import type { Place } from './data'
import { describeHex } from './hex-detail'
import { groupPlacesByAmenity } from './nearest'

const center = { lon: -122.0, lat: 37.0 }
const places: Place[] = [
  { name: 'Close Cafe', amenity: 'coffee', lon: -122.0, lat: 37.001 },
  { name: 'Far Gym', amenity: 'gym', lon: -122.0, lat: 37.02 },
]
const placesByAmenity = groupPlacesByAmenity(places)

describe('describeHex', () => {
  it('reports the nearest place and whether it is within the radius', () => {
    const detail = describeHex('cell', center, { amenities: ['coffee', 'gym'], radius: 500 }, placesByAmenity)
    expect(detail.metCount).toBe(1)
    expect(detail.amenities.map((row) => [row.amenity, row.nearest?.place.name, row.withinRadius])).toEqual([
      ['coffee', 'Close Cafe', true],
      ['gym', 'Far Gym', false],
    ])
  })

  it('handles an amenity with no places', () => {
    const detail = describeHex('cell', center, { amenities: ['library'], radius: 500 }, placesByAmenity)
    expect(detail.amenities).toEqual([{ amenity: 'library', nearest: null, withinRadius: false }])
    expect(detail.metCount).toBe(0)
  })

  it('handles an empty selection', () => {
    expect(describeHex('cell', center, { amenities: [], radius: 500 }, placesByAmenity).amenities).toEqual([])
  })
})
