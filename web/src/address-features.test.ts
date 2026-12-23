import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import type { AddressChunk } from './address-binary'
import { addressFeatureCollection } from './address-features'
import { AMENITIES } from './amenities'
import { makeAvoidTable } from './avoid-table-fixture'
import { hexCenter } from './hex-features'
import { everyAmenityAt, makeHexTable } from './hex-table-fixture'

const cell = latLngToCell(37.0, -122.0, 10)
const center = hexCenter(cell)
const detailGrid = {
  hexes: makeHexTable([cell], [everyAmenityAt(0)]),
  avoid: makeAvoidTable([{ freeway: 300 }]),
}
const codes = new Uint8Array(AMENITIES.length * 2)
codes[AMENITIES.indexOf('grocery') * 2 + 1] = 45
const chunk: AddressChunk = {
  cell: 'chunk-a',
  count: 2,
  distanceStep: 10,
  lon: Float64Array.of(center.lon, -121.5),
  lat: Float64Array.of(center.lat, 37.5),
  codes,
}
const everywhere = { west: -123, south: 36, east: -121, north: 38 }

describe('addressFeatureCollection', () => {
  it('makes a point with the walk and avoid distances of each address', () => {
    const [inside, outside] = addressFeatureCollection([chunk], everywhere, detailGrid).features
    expect(inside?.geometry.coordinates).toEqual([center.lon, center.lat])
    expect(inside?.properties).toMatchObject({ chunk: 'chunk-a', index: 0, grocery: 0, avoid_freeway: 300 })
    expect(outside?.properties).toMatchObject({ index: 1, grocery: 450 })
    // The second address is in no hexagon of the grid, so it is far from every site.
    expect(outside?.properties.avoid_freeway).toBeGreaterThan(100_000)
  })

  it('takes the commute of its hexagon', () => {
    const { features } = addressFeatureCollection([chunk], everywhere, detailGrid, Uint8Array.of(25))
    expect(features.map((feature) => feature.properties.commute)).toEqual([25, 91])
  })

  it('keeps only the addresses in the area', () => {
    const area = { west: -121.6, south: 37.4, east: -121.4, north: 37.6 }
    const features = addressFeatureCollection([chunk], area, detailGrid).features
    expect(features.map((feature) => feature.properties.index)).toEqual([1])
  })

  it('handles no chunks', () => {
    expect(addressFeatureCollection([], everywhere, detailGrid).features).toEqual([])
  })
})
