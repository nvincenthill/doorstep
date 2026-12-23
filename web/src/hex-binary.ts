import { splitLongToH3Index } from 'h3-js'

import { AMENITIES } from './amenities'
import { isFiniteNumber, isRecord, isUnknownArray } from './data'

export interface HexMeta {
  readonly release: string
  readonly resolution: number
  readonly count: number
  readonly distanceStep: number
}

// Columns, not objects: 382k hexes as objects with arrays cost about 90 MB of
// heap, and this table costs about 20 MB.
export interface HexTable {
  readonly release: string
  readonly resolution: number
  readonly count: number
  readonly distanceStep: number
  readonly cells: ReadonlyArray<string>
  // One block of `count` codes for each amenity, in AMENITIES order.
  readonly codes: Uint8Array
}

// The distance columns that hexes and addresses share.
export type DistanceColumns = Pick<HexTable, 'count' | 'distanceStep' | 'codes'>

const BYTES_PER_CELL_ID = 8
// The pipeline stops each walk at 1500 m. A larger value means "too far".
export const MAX_WALK_METERS = 1500
const GZIP_MAGIC = [0x1f, 0x8b] as const

export function hasSameAmenityOrder(value: unknown): boolean {
  return (
    isUnknownArray(value) &&
    value.length === AMENITIES.length &&
    value.every((amenity, index) => amenity === AMENITIES[index])
  )
}

export function parseHexMeta(json: unknown): HexMeta {
  if (
    !isRecord(json) ||
    typeof json.release !== 'string' ||
    !isFiniteNumber(json.resolution) ||
    !isFiniteNumber(json.count) ||
    !isFiniteNumber(json.distanceStep)
  ) {
    throw new Error('Hex metadata is missing a field')
  }
  // The distances are stored by position, so the app and the pipeline must agree on the order.
  if (!hasSameAmenityOrder(json.amenities)) {
    throw new Error('Hex metadata amenities do not match the app')
  }
  return { release: json.release, resolution: json.resolution, count: json.count, distanceStep: json.distanceStep }
}

export function isGzip(bytes: Uint8Array): boolean {
  return bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1]
}

// Some servers decompress the file on the way (Content-Encoding: gzip) and some
// do not, so look at the bytes, not at the headers.
export async function gunzipIfNeeded(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (!isGzip(bytes)) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// Layout from scripts/build_hexes.py, all little-endian: the low 32 bits of
// every cell id, then the high 32 bits, then one byte block for each amenity.
export function decodeHexes(meta: HexMeta, bytes: Uint8Array): HexTable {
  const { count } = meta
  const expectedLength = count * (BYTES_PER_CELL_ID + AMENITIES.length)
  if (bytes.length !== expectedLength) {
    throw new Error(`Hex data has ${bytes.length} bytes, expected ${expectedLength}`)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const cells = Array.from({ length: count }, (_, index) =>
    splitLongToH3Index(view.getUint32(index * 4, true), view.getUint32((count + index) * 4, true)),
  )
  return {
    release: meta.release,
    resolution: meta.resolution,
    count,
    distanceStep: meta.distanceStep,
    cells,
    codes: bytes.subarray(count * BYTES_PER_CELL_ID),
  }
}

export function distanceAt(table: DistanceColumns, amenityIndex: number, index: number): number {
  return (table.codes[amenityIndex * table.count + index] ?? 0) * table.distanceStep
}

export function walkDistanceAt(table: DistanceColumns, amenityIndex: number, index: number): number | null {
  const distance = distanceAt(table, amenityIndex, index)
  return distance <= MAX_WALK_METERS ? distance : null
}

// The pipeline writes the cells sorted, and all ids at one resolution have the
// same length, so string order is id order. indexOf over 382k cells is too slow
// for thousands of address dots.
export function findCellIndex(cells: ReadonlyArray<string>, cell: string): number {
  const search = (low: number, high: number): number => {
    if (low > high) return -1
    const middle = Math.floor((low + high) / 2)
    const value = cells[middle] ?? ''
    if (value === cell) return middle
    return value < cell ? search(middle + 1, high) : search(low, middle - 1)
  }
  return search(0, cells.length - 1)
}

// Layout from scripts/build_hexes.py: one little-endian 16-bit count for each
// 66 m hexagon, in the order of the hex file.
export function decodeAddressCounts(bytes: Uint8Array, count: number): Uint16Array {
  if (bytes.length !== count * 2) {
    throw new Error(`Address counts have ${bytes.length} bytes, expected ${count * 2}`)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Uint16Array.from({ length: count }, (_, index) => view.getUint16(index * 2, true))
}
