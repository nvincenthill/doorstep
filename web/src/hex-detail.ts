import type { Amenity } from './amenities'
import { findNearest, type NearestPlace, type PlacesByAmenity } from './nearest'
import type { Selection } from './scoring'

export interface AmenityDetail {
  readonly amenity: Amenity
  readonly nearest: NearestPlace | null
  readonly withinRadius: boolean
}

export interface HexDetail {
  readonly cell: string
  readonly metCount: number
  readonly amenities: ReadonlyArray<AmenityDetail>
}

export function describeHex(
  cell: string,
  center: { lon: number; lat: number },
  selection: Selection,
  placesByAmenity: PlacesByAmenity,
): HexDetail {
  const amenities = selection.amenities.map((amenity) => {
    const nearest = findNearest(placesByAmenity.get(amenity) ?? [], center.lon, center.lat)
    // Round like the pipeline does, so the panel and the map agree at the edge of the radius.
    const withinRadius = nearest !== null && Math.round(nearest.distance) <= selection.radius
    return { amenity, nearest, withinRadius }
  })
  return { cell, metCount: amenities.filter((detail) => detail.withinRadius).length, amenities }
}
