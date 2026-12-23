import { AMENITIES, type Amenity } from './amenities'
import type { Place } from './data'
import { distanceMeters } from './geo'

export type PlacesByAmenity = ReadonlyMap<Amenity, ReadonlyArray<Place>>

export interface NearestPlace {
  readonly place: Place
  readonly distance: number
}

export function groupPlacesByAmenity(places: ReadonlyArray<Place>): PlacesByAmenity {
  return new Map(AMENITIES.map((amenity) => [amenity, places.filter((place) => place.amenity === amenity)]))
}

// A linear scan over one amenity type (at most about 7k places) takes well
// under a millisecond, so a spatial index is not worth the extra code.
export function findNearest(places: ReadonlyArray<Place>, lon: number, lat: number): NearestPlace | null {
  return places.reduce<NearestPlace | null>((best, place) => {
    const distance = distanceMeters(lon, lat, place.lon, place.lat)
    if (best === null || distance < best.distance) return { place, distance }
    return best
  }, null)
}
