import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { cellToBoundary, cellToLatLng } from 'h3-js'

import { AMENITIES, type Amenity } from './amenities'
import type { AvoidKey, AvoidType } from './avoid'
import { avoidDistanceAt, type AvoidTable } from './avoid-binary'
import { distanceAt, type HexTable } from './hex-binary'

export type HexProperties = { readonly cell: string } & Readonly<Record<Amenity | AvoidKey, number>>

function hexProperties(table: HexTable, avoidTable: AvoidTable, index: number): HexProperties {
  const distanceTo = (amenity: Amenity): number => distanceAt(table, AMENITIES.indexOf(amenity), index)
  const avoidDistanceTo = (type: AvoidType): number => avoidDistanceAt(avoidTable, type, index)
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
    avoid_airport: avoidDistanceTo('airport'),
    avoid_power_plant: avoidDistanceTo('power_plant'),
    avoid_freeway: avoidDistanceTo('freeway'),
    avoid_rail_track: avoidDistanceTo('rail_track'),
    avoid_industrial: avoidDistanceTo('industrial'),
    avoid_landfill: avoidDistanceTo('landfill'),
    avoid_school: avoidDistanceTo('school'),
    avoid_nightlife: avoidDistanceTo('nightlife'),
  }
}

export function cellPolygon(cell: string): Polygon {
  // The second argument asks h3-js for GeoJSON order: [lng, lat] and a closed ring.
  return { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] }
}

export function hexFeature(
  table: HexTable,
  avoidTable: AvoidTable,
  index: number,
): Feature<Polygon, HexProperties> {
  const properties = hexProperties(table, avoidTable, index)
  return { type: 'Feature', geometry: cellPolygon(properties.cell), properties }
}

export function hexFeatureCollection(
  table: HexTable,
  avoidTable: AvoidTable,
  indexes: Iterable<number>,
): FeatureCollection<Polygon, HexProperties> {
  return { type: 'FeatureCollection', features: Array.from(indexes, (index) => hexFeature(table, avoidTable, index)) }
}

export function allIndexes(table: HexTable): Uint32Array {
  return Uint32Array.from({ length: table.count }, (_, index) => index)
}

export function hexCenter(cell: string): { lon: number; lat: number } {
  const [lat, lon] = cellToLatLng(cell)
  return { lon, lat }
}
