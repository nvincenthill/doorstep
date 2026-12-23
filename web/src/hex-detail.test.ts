import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { AMENITIES } from './amenities'
import { makeAvoidTable } from './avoid-table-fixture'
import type { Place } from './data'
import { describeHex, type HexGrid } from './hex-detail'
import { hexCenter } from './hex-features'
import { makeHexTable } from './hex-table-fixture'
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
const row = AMENITIES.map(() => 0)
const grids: HexGrid[] = [
  { hexes: makeHexTable([overviewCell], [row]), avoid: makeAvoidTable([{ airport: 2000 }]) },
  { hexes: makeHexTable([cell], [row]), avoid: makeAvoidTable([{ airport: 950, freeway: 1000 }]) },
]
const empty: Selection = { amenities: [], radius: 500, avoid: [], avoidRadius: 1000 }

describe('describeHex', () => {
  it('reports the nearest place and whether it is within the radius', () => {
    const detail = describeHex(cell, grids, { ...empty, amenities: ['coffee', 'gym'] }, placesByAmenity)
    expect(detail.metCount).toBe(1)
    expect(detail.amenities.map((row) => [row.amenity, row.nearest?.place.name, row.withinRadius])).toEqual([
      ['coffee', 'Close Cafe', true],
      ['gym', 'Far Gym', false],
    ])
  })

  it('handles an amenity with no places', () => {
    const detail = describeHex(cell, grids, { ...empty, amenities: ['library'] }, placesByAmenity)
    expect(detail.amenities).toEqual([{ amenity: 'library', nearest: null, withinRadius: false }])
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
