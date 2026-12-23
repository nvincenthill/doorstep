import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { makeAvoidTable } from './avoid-table-fixture'
import { allIndexes, hexCenter, hexFeature, hexFeatureCollection } from './hex-features'
import { everyAmenityAt, makeHexTable } from './hex-table-fixture'

const cell = latLngToCell(37.7615, -122.4216, 10)
const table = makeHexTable([cell], [{ grocery: 140, gym: 70, coffee: 110, park: 240, bar: 430, high_school: 410 }])
const avoidTable = makeAvoidTable([{ airport: 0, school: 450 }])

describe('hexFeature', () => {
  it('names each distance by amenity, in meters', () => {
    expect(hexFeature(table, avoidTable, 0).properties).toEqual({
      cell,
      ...everyAmenityAt(1510),
      grocery: 140,
      gym: 70,
      coffee: 110,
      park: 240,
      bar: 430,
      high_school: 410,
      avoid_airport: 0,
      avoid_power_plant: 5050,
      avoid_freeway: 5050,
      avoid_rail_track: 5050,
      avoid_industrial: 5050,
      avoid_landfill: 5050,
      avoid_school: 450,
      avoid_nightlife: 5050,
      commute: 91,
    })
  })

  it('has the commute of its row', () => {
    expect(hexFeature(table, avoidTable, 0, Uint8Array.of(25)).properties.commute).toBe(25)
  })

  it('has a closed ring in [lng, lat] order', () => {
    const [ring] = hexFeature(table, avoidTable, 0).geometry.coordinates
    expect(ring).toHaveLength(7)
    expect(ring?.[0]).toEqual(ring?.[6])
    expect(ring?.[0]?.[0]).toBeLessThan(-122)
  })
})

describe('hexFeatureCollection', () => {
  it('builds only the requested hexes', () => {
    expect(hexFeatureCollection(table, avoidTable, [0]).features).toHaveLength(1)
    expect(hexFeatureCollection(table, avoidTable, []).features).toEqual([])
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
