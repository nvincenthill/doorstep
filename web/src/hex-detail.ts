import { latLngToCell } from 'h3-js'

import type { AddressChunk } from './address-binary'
import { AMENITIES, type Amenity } from './amenities'
import type { AvoidType } from './avoid'
import { nearestAvoidSite, type AvoidSite, type AvoidTable } from './avoid-binary'
import type { CommuteSpot } from './commute-engine'
import { findCellIndex, walkDistanceAt, type DistanceColumns, type HexTable } from './hex-binary'
import { hexCenter } from './hex-features'
import { findNearest, type NearestPlace, type PlacesByAmenity } from './nearest'
import { radiusFor, type Selection } from './scoring'

export interface AmenityDetail {
  readonly amenity: Amenity
  // The nearest place in a straight line, for its name. The browser does not
  // know which place the walk goes to, and it is usually the same one.
  readonly nearest: NearestPlace | null
  // The walk distance, or null past MAX_WALK_METERS. For a hexagon it is the
  // median of its addresses.
  readonly walkDistance: number | null
  // The amenity's own limit, or the default limit.
  readonly radius: number
  readonly withinRadius: boolean
}

export interface AvoidDetail {
  readonly type: AvoidType
  readonly site: AvoidSite | null
  readonly farEnough: boolean
}

// One grid of the map: the hexagons and the avoid distances of the same rows.
export interface HexGrid {
  readonly hexes: HexTable
  readonly avoid: AvoidTable
}

export interface LonLat {
  readonly lon: number
  readonly lat: number
}

interface SpotDetail {
  // The 66 m hexagon of the spot, for the nearby homes link.
  readonly cell: string
  readonly position: LonLat
  readonly metCount: number
  readonly amenities: ReadonlyArray<AmenityDetail>
  readonly tooCloseCount: number
  readonly avoid: ReadonlyArray<AvoidDetail>
}

export interface HexDetail extends SpotDetail {
  readonly kind: 'hex'
}

export interface AddressDetail extends SpotDetail {
  readonly kind: 'address'
  readonly label: string
}

export type Detail = HexDetail | AddressDetail

export interface GridRow {
  readonly grid: HexGrid
  readonly index: number
}

export function findRow(cell: string, grids: ReadonlyArray<HexGrid>): GridRow | undefined {
  return grids
    .map((grid) => ({ grid, index: findCellIndex(grid.hexes.cells, cell) }))
    .find(({ index }) => index >= 0)
}

// An address takes its avoid distances from its 66 m hexagon: the error is
// about the size of the 50 m avoid step, and the address files stay small.
export function addressAvoidRow(position: LonLat, detailGrid: HexGrid): GridRow | undefined {
  const cell = latLngToCell(position.lat, position.lon, detailGrid.hexes.resolution)
  return findRow(cell, [detailGrid])
}

// The commute has one value for each hexagon, so an address takes the value of
// its 66 m hexagon.
export function commuteSpot(detail: Detail, detailGrid: HexGrid, overviewGrid: HexGrid): CommuteSpot | null {
  const row = detail.kind === 'hex' ? findRow(detail.cell, [detailGrid, overviewGrid]) : addressAvoidRow(detail.position, detailGrid)
  if (row === undefined) return null
  return { grid: row.grid === detailGrid ? 'detail' : 'overview', index: row.index }
}

function describeAvoid(row: GridRow | undefined, selection: Selection): ReadonlyArray<AvoidDetail> {
  if (row === undefined) return []
  return selection.avoid.map((type) => {
    const site = nearestAvoidSite(row.grid.avoid, type, row.index)
    return { type, site, farEnough: site === null || site.distance >= selection.avoidRadius }
  })
}

interface Source {
  readonly distances: DistanceColumns | undefined
  readonly index: number
  readonly avoidRow: GridRow | undefined
}

function describeSpot(
  cell: string,
  position: LonLat,
  source: Source,
  selection: Selection,
  placesByAmenity: PlacesByAmenity,
): SpotDetail {
  const { distances, index } = source
  const amenities = selection.amenities.map((amenity) => {
    const nearest = findNearest(placesByAmenity.get(amenity) ?? [], position.lon, position.lat)
    const walkDistance = distances === undefined ? null : walkDistanceAt(distances, AMENITIES.indexOf(amenity), index)
    const radius = radiusFor(selection, amenity)
    const withinRadius = walkDistance !== null && walkDistance <= radius
    return { amenity, nearest, walkDistance, radius, withinRadius }
  })
  const avoid = describeAvoid(source.avoidRow, selection)
  return {
    cell,
    position,
    metCount: amenities.filter((detail) => detail.withinRadius).length,
    amenities,
    tooCloseCount: avoid.filter((detail) => !detail.farEnough).length,
    avoid,
  }
}

export function describeHex(
  cell: string,
  grids: ReadonlyArray<HexGrid>,
  selection: Selection,
  placesByAmenity: PlacesByAmenity,
): HexDetail {
  const row = findRow(cell, grids)
  const source = { distances: row?.grid.hexes, index: row?.index ?? -1, avoidRow: row }
  return { kind: 'hex', ...describeSpot(cell, hexCenter(cell), source, selection, placesByAmenity) }
}

export function describeAddress(
  chunk: AddressChunk,
  index: number,
  label: string,
  detailGrid: HexGrid,
  selection: Selection,
  placesByAmenity: PlacesByAmenity,
): AddressDetail {
  const position = { lon: chunk.lon[index] ?? 0, lat: chunk.lat[index] ?? 0 }
  const cell = latLngToCell(position.lat, position.lon, detailGrid.hexes.resolution)
  const source = { distances: chunk, index, avoidRow: addressAvoidRow(position, detailGrid) }
  return { kind: 'address', label, ...describeSpot(cell, position, source, selection, placesByAmenity) }
}
