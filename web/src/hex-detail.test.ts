import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import type { AddressChunk } from './address-binary'
import { AMENITIES } from './amenities'
import { makeAvoidTable } from './avoid-table-fixture'
import type { Place } from './data'
import { commuteSpot, describeAddress, describeHex, type HexGrid } from './hex-detail'
import { hexCenter } from './hex-features'
import { everyAmenityAt, makeHexTable } from './hex-table-fixture'
import { groupPlacesByAmenity } from './nearest'
import type { Selection } from './scoring'

const cell = latLngToCell(37.0, -122.0, 10)
const overviewCell = latLngToCell(37.0, -122.0, 9)
const center = hexCenter(cell)
const places: Place[] = [
  { name: 'Close Cafe', amenity: 'coffee', lon: center.lon, lat: center.lat + 0.001 },
  { name: 'Far Gym', amenity: 'gym', lon: center.lon, lat: center.lat + 0.02 },
]
const placesByAmenity = groupPlacesByAmenity(places)
const walk = { ...everyAmenityAt(0), gym: 1510, coffee: 450, library: 1510 }
const grids: HexGrid[] = [
  { hexes: makeHexTable([overviewCell], [everyAmenityAt(0)]), avoid: makeAvoidTable([{ airport: 2000 }]) },
  { hexes: makeHexTable([cell], [walk]), avoid: makeAvoidTable([{ airport: 950, freeway: 1000 }]) },
]
const empty: Selection = { amenities: [], radius: 500, radiusOverrides: {}, avoid: [], avoidRadius: 1000, maxCommute: null }

describe('describeHex', () => {
  it('reports the nearest place and whether its walk distance is within the radius', () => {
    const detail = describeHex(cell, grids, { ...empty, amenities: ['coffee', 'gym'] }, placesByAmenity)
    expect(detail.metCount).toBe(1)
    expect(
      detail.amenities.map((row) => [row.amenity, row.nearest?.place.name, row.walkDistance, row.withinRadius]),
    ).toEqual([
      ['coffee', 'Close Cafe', 450, true],
      ['gym', 'Far Gym', null, false],
    ])
  })

  it('uses the walk distance, not the straight line, at the edge of the radius', () => {
    const detail = describeHex(cell, grids, { ...empty, amenities: ['coffee'], radius: 400 }, placesByAmenity)
    // Close Cafe is about 111 m away in a straight line, but 450 m on foot.
    expect(detail.amenities[0]?.withinRadius).toBe(false)
  })

  it('has no walk distance for a hexagon that is in no grid', () => {
    const outside = latLngToCell(38.5, -122.5, 10)
    const detail = describeHex(outside, grids, { ...empty, amenities: ['coffee'] }, placesByAmenity)
    expect(detail.amenities[0]?.walkDistance).toBeNull()
    expect(detail.avoid).toEqual([])
  })

  it('uses the amenity limit for that amenity', () => {
    const selection = { ...empty, amenities: ['coffee'] as const, radiusOverrides: { coffee: 400 } }
    expect(describeHex(cell, grids, selection, placesByAmenity).amenities[0]).toMatchObject({ radius: 400, withinRadius: false })
  })

  it('handles an amenity with no places', () => {
    const detail = describeHex(cell, grids, { ...empty, amenities: ['library'] }, placesByAmenity)
    expect(detail.amenities).toEqual([{ amenity: 'library', nearest: null, walkDistance: null, radius: 500, withinRadius: false }])
    expect(detail.metCount).toBe(0)
  })

  it('handles an empty selection', () => {
    const detail = describeHex(cell, grids, empty, placesByAmenity)
    expect(detail.amenities).toEqual([])
    expect(detail.avoid).toEqual([])
  })

  it('reports each avoid type, also when no site is near', () => {
    const selection: Selection = { ...empty, avoid: ['airport', 'freeway', 'landfill'] }
    const detail = describeHex(cell, grids, selection, placesByAmenity)
    expect(detail.tooCloseCount).toBe(1)
    expect(detail.avoid).toEqual([
      { type: 'airport', site: { name: 'Test site', distance: 950 }, farEnough: false },
      { type: 'freeway', site: { name: 'Test site', distance: 1000 }, farEnough: true },
      { type: 'landfill', site: null, farEnough: true },
    ])
  })

  it('uses the grid that contains the hexagon', () => {
    const detail = describeHex(overviewCell, grids, { ...empty, avoid: ['airport'] }, placesByAmenity)
    expect(detail.avoid[0]?.site?.distance).toBe(2000)
  })
})

describe('describeAddress', () => {
  const codes = new Uint8Array(AMENITIES.length)
  codes[AMENITIES.indexOf('coffee')] = 20
  codes[AMENITIES.indexOf('gym')] = 200
  const chunk: AddressChunk = {
    cell: 'chunk',
    count: 1,
    distanceStep: 10,
    lon: Float64Array.of(center.lon),
    lat: Float64Array.of(center.lat),
    codes,
  }
  const detailGrid = grids[1]
  if (detailGrid === undefined) throw new Error('Missing fixture grid')

  it('uses the walk distance of the address and the avoid row of its hexagon', () => {
    const selection: Selection = { ...empty, amenities: ['coffee', 'gym'], avoid: ['airport'] }
    const detail = describeAddress(chunk, 0, '1 A St', detailGrid, selection, placesByAmenity)
    expect(detail.kind).toBe('address')
    expect(detail.label).toBe('1 A St')
    expect(detail.cell).toBe(cell)
    expect(detail.amenities.map((row) => [row.walkDistance, row.withinRadius])).toEqual([
      [200, true],
      [null, false],
    ])
    expect(detail.avoid[0]?.site?.distance).toBe(950)
    expect(detail.tooCloseCount).toBe(1)
  })

  it('has no avoid rows for an address outside the grid', () => {
    const far = { ...chunk, lon: Float64Array.of(-122.5), lat: Float64Array.of(38.5) }
    const detail = describeAddress(far, 0, 'Far', detailGrid, { ...empty, avoid: ['airport'] }, placesByAmenity)
    expect(detail.avoid).toEqual([])
  })
})

describe('commuteSpot', () => {
  const [overviewGrid, detailGrid] = grids
  if (overviewGrid === undefined || detailGrid === undefined) throw new Error('The test needs two grids')
  const spotOf = (name: string) => commuteSpot(describeHex(name, grids, empty, placesByAmenity), detailGrid, overviewGrid)

  it('finds the row in the grid of the hexagon', () => {
    expect(spotOf(cell)).toEqual({ grid: 'detail', index: 0 })
    expect(spotOf(overviewCell)).toEqual({ grid: 'overview', index: 0 })
  })

  it('has no row outside the grids', () => {
    expect(spotOf(latLngToCell(38.5, -122.5, 10))).toBeNull()
  })
})
