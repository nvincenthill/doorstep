import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { cellToBoundary, cellToLatLng } from 'h3-js'

import { AMENITIES, type Amenity } from './amenities'
import { distanceAt, type HexTable } from './hex-binary'

export type HexProperties = { readonly cell: string } & Readonly<Record<Amenity, number>>

function hexProperties(table: HexTable, index: number): HexProperties {
  const distanceTo = (amenity: Amenity): number => distanceAt(table, AMENITIES.indexOf(amenity), index)
  return {
    cell: table.cells[index] ?? '',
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

export function cellPolygon(cell: string): Polygon {
  // The second argument asks h3-js for GeoJSON order: [lng, lat] and a closed ring.
  return { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] }
}

export function hexFeature(table: HexTable, index: number): Feature<Polygon, HexProperties> {
  const properties = hexProperties(table, index)
  return { type: 'Feature', geometry: cellPolygon(properties.cell), properties }
}

export function hexFeatureCollection(
  table: HexTable,
  indexes: Iterable<number>,
): FeatureCollection<Polygon, HexProperties> {
  return { type: 'FeatureCollection', features: Array.from(indexes, (index) => hexFeature(table, index)) }
}

export function allIndexes(table: HexTable): Uint32Array {
  return Uint32Array.from({ length: table.count }, (_, index) => index)
}

export function hexCenter(cell: string): { lon: number; lat: number } {
  const [lat, lon] = cellToLatLng(cell)
  return { lon, lat }
}
