import { AMENITIES, type Amenity } from './amenities'
import type { HexTable } from './hex-binary'

const DISTANCE_STEP = 10
const TOO_FAR_METERS = 1510

export type AmenityDistances = Readonly<Partial<Record<Amenity, number>>>

export function everyAmenityAt(distance: number): AmenityDistances {
  return Object.fromEntries(AMENITIES.map((amenity) => [amenity, distance]))
}

// Builds a HexTable for tests from walk distances in meters, one row for each
// cell. An amenity that a row leaves out is too far.
export function makeHexTable(cells: ReadonlyArray<string>, distances: ReadonlyArray<AmenityDistances>): HexTable {
  const count = cells.length
  const codes = Uint8Array.from({ length: count * AMENITIES.length }, (_, position) => {
    const amenity = AMENITIES[Math.floor(position / count)]
    const row = distances[position % count]
    const meters = amenity === undefined ? TOO_FAR_METERS : (row?.[amenity] ?? TOO_FAR_METERS)
    return Math.round(meters / DISTANCE_STEP)
  })
  return { release: 'test', resolution: 10, count, distanceStep: DISTANCE_STEP, cells, codes }
}
