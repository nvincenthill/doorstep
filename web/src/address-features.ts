import type { Feature, FeatureCollection, Point } from 'geojson'

import type { AddressChunk } from './address-binary'
import { addressAvoidRow, type HexGrid } from './hex-detail'
import { distanceProperties, type DistanceProperties } from './hex-features'
import type { Bounds } from './hex-viewport'

export type AddressProperties = { readonly chunk: string; readonly index: number } & DistanceProperties

function isInside(bounds: Bounds, lon: number, lat: number): boolean {
  return lon >= bounds.west && lon <= bounds.east && lat >= bounds.south && lat <= bounds.north
}

function addressFeature(
  chunk: AddressChunk,
  index: number,
  detailGrid: HexGrid,
  commute: Uint8Array | null,
): Feature<Point, AddressProperties> {
  const lon = chunk.lon[index] ?? 0
  const lat = chunk.lat[index] ?? 0
  const row = addressAvoidRow({ lon, lat }, detailGrid)
  const avoidRow = row === undefined ? undefined : { table: row.grid.avoid, index: row.index }
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: { chunk: chunk.cell, index, ...distanceProperties(chunk, index, avoidRow, commute) },
  }
}

// Only the addresses in the area, so a dense chunk of 90k addresses does not
// fill the map worker.
export function addressFeatureCollection(
  chunks: ReadonlyArray<AddressChunk>,
  area: Bounds,
  detailGrid: HexGrid,
  commute: Uint8Array | null = null,
): FeatureCollection<Point, AddressProperties> {
  const features = chunks.flatMap((chunk) =>
    Array.from({ length: chunk.count }, (_, index) => index)
      .filter((index) => isInside(area, chunk.lon[index] ?? 0, chunk.lat[index] ?? 0))
      .map((index) => addressFeature(chunk, index, detailGrid, commute)),
  )
  return { type: 'FeatureCollection', features }
}
