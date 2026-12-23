import { cellToBoundary, cellToLatLng } from 'h3-js'

import { allIndexes } from './hex-features'
import type { HexTable } from './hex-binary'

export interface Bounds {
  readonly west: number
  readonly south: number
  readonly east: number
  readonly north: number
}

export interface HexCenters {
  readonly indexes: Uint32Array
  readonly lon: Float64Array
  readonly lat: Float64Array
}

export function computeCenters(table: HexTable): HexCenters {
  const centers = table.cells.map((cell) => cellToLatLng(cell))
  return {
    indexes: allIndexes(table),
    lat: Float64Array.from(centers, ([lat]) => lat),
    lon: Float64Array.from(centers, ([, lon]) => lon),
  }
}

export function cellBounds(cell: string): Bounds {
  const corners = cellToBoundary(cell)
  const latitudes = corners.map(([lat]) => lat)
  const longitudes = corners.map(([, lon]) => lon)
  return {
    west: Math.min(...longitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    north: Math.max(...latitudes),
  }
}

export function padBounds(bounds: Bounds, fraction: number): Bounds {
  const padX = (bounds.east - bounds.west) * fraction
  const padY = (bounds.north - bounds.south) * fraction
  return {
    west: bounds.west - padX,
    south: bounds.south - padY,
    east: bounds.east + padX,
    north: bounds.north + padY,
  }
}

export function containsBounds(outer: Bounds, inner: Bounds): boolean {
  return outer.west <= inner.west && outer.south <= inner.south && outer.east >= inner.east && outer.north >= inner.north
}

export function indexesInBounds(centers: HexCenters, bounds: Bounds): Uint32Array {
  return centers.indexes.filter((index) => {
    const lon = centers.lon[index] ?? NaN
    const lat = centers.lat[index] ?? NaN
    return lon >= bounds.west && lon <= bounds.east && lat >= bounds.south && lat <= bounds.north
  })
}

export function shouldReloadDetail(zoom: number, minZoom: number, view: Bounds, loaded: Bounds | null): boolean {
  if (zoom < minZoom) return false
  return loaded === null || !containsBounds(loaded, view)
}
