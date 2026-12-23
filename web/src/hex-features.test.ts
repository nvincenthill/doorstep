import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { allIndexes, hexCenter, hexFeature, hexFeatureCollection } from './hex-features'
import { makeHexTable } from './hex-table-fixture'

const cell = latLngToCell(37.7615, -122.4216, 10)
const table = makeHexTable([cell], [[140, 70, 110, 240, 430, 410, 330, 310]])

describe('hexFeature', () => {
  it('names each distance by amenity, in meters', () => {
    expect(hexFeature(table, 0).properties).toEqual({
      cell,
      grocery: 140,
      gym: 70,
      coffee: 110,
      park: 240,
      pharmacy: 430,
      school: 410,
      transit: 330,
      library: 310,
    })
  })

  it('has a closed ring in [lng, lat] order', () => {
    const [ring] = hexFeature(table, 0).geometry.coordinates
    expect(ring).toHaveLength(7)
    expect(ring?.[0]).toEqual(ring?.[6])
    expect(ring?.[0]?.[0]).toBeLessThan(-122)
  })
})

describe('hexFeatureCollection', () => {
  it('builds only the requested hexes', () => {
    expect(hexFeatureCollection(table, [0]).features).toHaveLength(1)
    expect(hexFeatureCollection(table, []).features).toEqual([])
  })
})

describe('allIndexes', () => {
  it('lists every row', () => {
    expect(Array.from(allIndexes(table))).toEqual([0])
    expect(allIndexes(makeHexTable([], []))).toHaveLength(0)
  })
})

describe('hexCenter', () => {
  it('returns the center near the source point', () => {
    const center = hexCenter(cell)
    expect(center.lon).toBeCloseTo(-122.4216, 2)
    expect(center.lat).toBeCloseTo(37.7615, 2)
  })
})
