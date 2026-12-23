import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { cellToBoundary, cellToLatLng } from 'h3-js'

import { AMENITIES, type Amenity } from './amenities'
import type { HexRecord } from './data'

export type HexProperties = { readonly cell: string } & Readonly<Record<Amenity, number>>

function hexProperties(hex: HexRecord): HexProperties {
  const distanceTo = (amenity: Amenity): number => hex.distances[AMENITIES.indexOf(amenity)] ?? Infinity
  return {
    cell: hex.cell,
    grocery: distanceTo('grocery'),
    gym: distanceTo('gym'),
    coffee: distanceTo('coffee'),
    park: distanceTo('park'),
    pharmacy: distanceTo('pharmacy'),
    school: distanceTo('school'),
    transit: distanceTo('transit'),
    library: distanceTo('library'),
  }
}

export function hexFeature(hex: HexRecord): Feature<Polygon, HexProperties> {
  // The second argument asks h3-js for GeoJSON order: [lng, lat] and a closed ring.
  const ring = cellToBoundary(hex.cell, true)
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: hexProperties(hex),
  }
}

export function hexFeatureCollection(hexes: ReadonlyArray<HexRecord>): FeatureCollection<Polygon, HexProperties> {
  return { type: 'FeatureCollection', features: hexes.map(hexFeature) }
}

export function hexCenter(cell: string): { lon: number; lat: number } {
  const [lat, lon] = cellToLatLng(cell)
  return { lon, lat }
}
