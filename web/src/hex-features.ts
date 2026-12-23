import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { cellToBoundary, cellToLatLng } from 'h3-js'

import { AMENITIES, type Amenity } from './amenities'
import type { AvoidKey, AvoidType } from './avoid'
import { avoidDistanceAt, type AvoidTable } from './avoid-binary'
import { TOO_LONG_MINUTES } from './commute'
import { distanceAt, type DistanceColumns, type HexTable } from './hex-binary'

export type DistanceProperties = Readonly<Record<Amenity | AvoidKey | 'commute', number>>
export type HexProperties = { readonly cell: string } & DistanceProperties

// A spot with no avoid row (outside the hex grid) counts as far from all sites.
const FAR_AWAY_METERS = 1_000_000

export interface AvoidRow {
  readonly table: AvoidTable
  readonly index: number
}

// Hexes and address dots carry the same properties, so one color expression
// paints both.
export function distanceProperties(
  distances: DistanceColumns,
  index: number,
  avoidRow: AvoidRow | undefined,
  commute: Uint8Array | null = null,
): DistanceProperties {
  const distanceTo = (amenity: Amenity): number => distanceAt(distances, AMENITIES.indexOf(amenity), index)
  const avoidDistanceTo = (type: AvoidType): number =>
    avoidRow === undefined ? FAR_AWAY_METERS : avoidDistanceAt(avoidRow.table, type, avoidRow.index)
  return {
    grocery: distanceTo('grocery'),
    convenience: distanceTo('convenience'),
    pharmacy: distanceTo('pharmacy'),
    bank: distanceTo('bank'),
    farmers_market: distanceTo('farmers_market'),
    transit: distanceTo('transit'),
    doctor: distanceTo('doctor'),
    childcare: distanceTo('childcare'),
    elementary_school: distanceTo('elementary_school'),
    high_school: distanceTo('high_school'),
    library: distanceTo('library'),
    park: distanceTo('park'),
    dog_park: distanceTo('dog_park'),
    gym: distanceTo('gym'),
    swimming_pool: distanceTo('swimming_pool'),
    restaurant: distanceTo('restaurant'),
    coffee: distanceTo('coffee'),
    bar: distanceTo('bar'),
    movie_theater: distanceTo('movie_theater'),
    avoid_airport: avoidDistanceTo('airport'),
    avoid_power_plant: avoidDistanceTo('power_plant'),
    avoid_freeway: avoidDistanceTo('freeway'),
    avoid_rail_track: avoidDistanceTo('rail_track'),
    avoid_industrial: avoidDistanceTo('industrial'),
    avoid_landfill: avoidDistanceTo('landfill'),
    avoid_school: avoidDistanceTo('school'),
    avoid_nightlife: avoidDistanceTo('nightlife'),
    // The commute has the same rows as the avoid table.
    commute: commute?.[avoidRow?.index ?? -1] ?? TOO_LONG_MINUTES,
  }
}

function hexProperties(
  table: HexTable,
  avoidTable: AvoidTable,
  index: number,
  commute: Uint8Array | null,
): HexProperties {
  return { cell: table.cells[index] ?? '', ...distanceProperties(table, index, { table: avoidTable, index }, commute) }
}

export function cellPolygon(cell: string): Polygon {
  // The second argument asks h3-js for GeoJSON order: [lng, lat] and a closed ring.
  return { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] }
}

export function hexFeature(
  table: HexTable,
  avoidTable: AvoidTable,
  index: number,
  commute: Uint8Array | null = null,
): Feature<Polygon, HexProperties> {
  const properties = hexProperties(table, avoidTable, index, commute)
  return { type: 'Feature', geometry: cellPolygon(properties.cell), properties }
}

export function hexFeatureCollection(
  table: HexTable,
  avoidTable: AvoidTable,
  indexes: Iterable<number>,
  commute: Uint8Array | null = null,
): FeatureCollection<Polygon, HexProperties> {
  const features = Array.from(indexes, (index) => hexFeature(table, avoidTable, index, commute))
  return { type: 'FeatureCollection', features }
}

export function allIndexes(table: HexTable): Uint32Array {
  return Uint32Array.from({ length: table.count }, (_, index) => index)
}

export function hexCenter(cell: string): { lon: number; lat: number } {
  const [lat, lon] = cellToLatLng(cell)
  return { lon, lat }
}
