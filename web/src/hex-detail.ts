import { AMENITIES, type Amenity } from './amenities'
import type { AvoidType } from './avoid'
import { nearestAvoidSite, type AvoidSite, type AvoidTable } from './avoid-binary'
import { walkDistanceAt, type HexTable } from './hex-binary'
import { hexCenter } from './hex-features'
import { findNearest, type NearestPlace, type PlacesByAmenity } from './nearest'
import type { Selection } from './scoring'

export interface AmenityDetail {
  readonly amenity: Amenity
  // The nearest place in a straight line, for its name. The hex value is a
  // median over many addresses, so no single place owns the walk distance.
  readonly nearest: NearestPlace | null
  // The median walk distance of the hex addresses, or null past MAX_WALK_METERS.
  readonly walkDistance: number | null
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

export interface HexDetail {
  readonly cell: string
  readonly metCount: number
  readonly amenities: ReadonlyArray<AmenityDetail>
  readonly tooCloseCount: number
  readonly avoid: ReadonlyArray<AvoidDetail>
}

interface GridRow {
  readonly grid: HexGrid
  readonly index: number
}

function findRow(cell: string, grids: ReadonlyArray<HexGrid>): GridRow | undefined {
  return grids.map((grid) => ({ grid, index: grid.hexes.cells.indexOf(cell) })).find(({ index }) => index >= 0)
}

function describeAvoid(row: GridRow | undefined, selection: Selection): ReadonlyArray<AvoidDetail> {
  if (row === undefined) return []
  return selection.avoid.map((type) => {
    const site = nearestAvoidSite(row.grid.avoid, type, row.index)
    return { type, site, farEnough: site === null || site.distance >= selection.avoidRadius }
  })
}

export function describeHex(
  cell: string,
  grids: ReadonlyArray<HexGrid>,
  selection: Selection,
  placesByAmenity: PlacesByAmenity,
): HexDetail {
  const center = hexCenter(cell)
  const row = findRow(cell, grids)
  const amenities = selection.amenities.map((amenity) => {
    const nearest = findNearest(placesByAmenity.get(amenity) ?? [], center.lon, center.lat)
    const walkDistance = row === undefined ? null : walkDistanceAt(row.grid.hexes, AMENITIES.indexOf(amenity), row.index)
    const withinRadius = walkDistance !== null && walkDistance <= selection.radius
    return { amenity, nearest, walkDistance, withinRadius }
  })
  const avoid = describeAvoid(row, selection)
  return {
    cell,
    metCount: amenities.filter((detail) => detail.withinRadius).length,
    amenities,
    tooCloseCount: avoid.filter((detail) => !detail.farEnough).length,
    avoid,
  }
}
