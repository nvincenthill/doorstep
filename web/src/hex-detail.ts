import type { Amenity } from './amenities'
import type { AvoidType } from './avoid'
import { nearestAvoidSite, type AvoidSite, type AvoidTable } from './avoid-binary'
import type { HexTable } from './hex-binary'
import { hexCenter } from './hex-features'
import { findNearest, type NearestPlace, type PlacesByAmenity } from './nearest'
import type { Selection } from './scoring'

export interface AmenityDetail {
  readonly amenity: Amenity
  readonly nearest: NearestPlace | null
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

function describeAvoid(cell: string, grids: ReadonlyArray<HexGrid>, selection: Selection): ReadonlyArray<AvoidDetail> {
  const rows = grids.map((grid) => ({ table: grid.avoid, index: grid.hexes.cells.indexOf(cell) }))
  const row = rows.find(({ index }) => index >= 0)
  if (row === undefined) return []
  return selection.avoid.map((type) => {
    const site = nearestAvoidSite(row.table, type, row.index)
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
  const amenities = selection.amenities.map((amenity) => {
    const nearest = findNearest(placesByAmenity.get(amenity) ?? [], center.lon, center.lat)
    // Round like the pipeline does, so the panel and the map agree at the edge of the radius.
    const withinRadius = nearest !== null && Math.round(nearest.distance) <= selection.radius
    return { amenity, nearest, withinRadius }
  })
  const avoid = describeAvoid(cell, grids, selection)
  return {
    cell,
    metCount: amenities.filter((detail) => detail.withinRadius).length,
    amenities,
    tooCloseCount: avoid.filter((detail) => !detail.farEnough).length,
    avoid,
  }
}
