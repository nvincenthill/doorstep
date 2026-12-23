import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { hexCenter, hexFeature, hexFeatureCollection } from './hex-features'

const cell = latLngToCell(37.7615, -122.4216, 9)
const hex = { cell, distances: [138, 65, 106, 242, 430, 412, 331, 308] }

describe('hexFeature', () => {
  it('names each distance by amenity', () => {
    const feature = hexFeature(hex)
    expect(feature.properties).toEqual({
      cell,
      grocery: 138,
      gym: 65,
      coffee: 106,
      park: 242,
      pharmacy: 430,
      school: 412,
      transit: 331,
      library: 308,
    })
  })

  it('has a closed ring in [lng, lat] order', () => {
    const [ring] = hexFeature(hex).geometry.coordinates
    expect(ring).toHaveLength(7)
    expect(ring?.[0]).toEqual(ring?.[6])
    expect(ring?.[0]?.[0]).toBeLessThan(-122)
  })
})

describe('hexFeatureCollection', () => {
  it('is empty for no hexes', () => {
    expect(hexFeatureCollection([]).features).toEqual([])
  })
})

describe('hexCenter', () => {
  it('returns the center near the source point', () => {
    const center = hexCenter(cell)
    expect(center.lon).toBeCloseTo(-122.4216, 2)
    expect(center.lat).toBeCloseTo(37.7615, 2)
  })
})
