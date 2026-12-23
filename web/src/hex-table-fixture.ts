import { AMENITIES } from './amenities'
import type { HexTable } from './hex-binary'

const DISTANCE_STEP = 10

// Builds a HexTable for tests from distances in meters, one row for each cell.
export function makeHexTable(cells: ReadonlyArray<string>, distances: ReadonlyArray<ReadonlyArray<number>>): HexTable {
  const count = cells.length
  const codes = Uint8Array.from({ length: count * AMENITIES.length }, (_, position) => {
    const amenityIndex = Math.floor(position / count)
    const index = position % count
    return Math.round((distances[index]?.[amenityIndex] ?? 0) / DISTANCE_STEP)
  })
  return { release: 'test', resolution: 10, count, distanceStep: DISTANCE_STEP, cells, codes }
}
