import { readFileSync } from 'node:fs'

import { h3IndexToSplitLong, latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { AMENITIES } from './amenities'
import { decodeAddressCounts, decodeHexes, distanceAt, findCellIndex, gunzipIfNeeded, isGzip, parseHexMeta, type HexMeta } from './hex-binary'

const cells = [latLngToCell(37.7615, -122.4216, 10), latLngToCell(37.4457, -122.1617, 10)]

function encode(codes: ReadonlyArray<ReadonlyArray<number>>): Uint8Array<ArrayBuffer> {
  const count = cells.length
  const bytes = new Uint8Array(count * (8 + AMENITIES.length))
  const view = new DataView(bytes.buffer)
  cells.forEach((cell, index) => {
    const [low, high] = h3IndexToSplitLong(cell)
    view.setUint32(index * 4, low, true)
    view.setUint32((count + index) * 4, high, true)
  })
  codes.forEach((row, amenityIndex) => row.forEach((code, index) => (bytes[count * 8 + amenityIndex * count + index] = code)))
  return bytes
}

const meta: HexMeta = { release: 'r', resolution: 10, count: cells.length, distanceStep: 10 }
const codes = AMENITIES.map((_, amenityIndex) => [amenityIndex, 151])

describe('decodeHexes', () => {
  it('decodes cell ids and distances in meters', () => {
    const table = decodeHexes(meta, encode(codes))
    expect(table.cells).toEqual(cells)
    expect(AMENITIES.map((_, amenityIndex) => distanceAt(table, amenityIndex, 0))).toEqual(AMENITIES.map((_, amenityIndex) => amenityIndex * 10))
    expect(AMENITIES.map((_, amenityIndex) => distanceAt(table, amenityIndex, 1))).toEqual(AMENITIES.map(() => 1510))
  })

  it('rejects data with the wrong length', () => {
    expect(() => decodeHexes({ ...meta, count: 3 }, encode(codes))).toThrow(/expected/)
  })

  it('decodes an empty file', () => {
    expect(decodeHexes({ ...meta, count: 0 }, new Uint8Array(0)).cells).toEqual([])
  })
})

describe('gunzipIfNeeded', () => {
  it('decompresses gzip data', async () => {
    const raw = encode(codes)
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
    expect(isGzip(compressed)).toBe(true)
    expect(await gunzipIfNeeded(compressed)).toEqual(raw)
  })

  it('returns data that is not gzip unchanged', async () => {
    const raw = encode(codes)
    expect(await gunzipIfNeeded(raw)).toBe(raw)
  })
})

describe('parseHexMeta', () => {
  it('rejects a different amenity order', () => {
    const json = { ...meta, amenities: [...AMENITIES].reverse() }
    expect(() => parseHexMeta(json)).toThrow(/amenities/)
  })

  it('rejects a missing field', () => {
    expect(() => parseHexMeta({ release: 'r', amenities: [...AMENITIES] })).toThrow(/missing/)
  })
})

// Checks that the pipeline (Python) and the app (TypeScript) agree on the format.
describe.each([
  ['hexes', 10],
  ['hexes-r9', 9],
])('the generated data file %s', (name, resolution) => {
  it('decodes, and Palo Alto University Ave is a 500 to 900 m walk from Caltrain', async () => {
    const dataDir = new URL('../public/data/', import.meta.url)
    const fileMeta = parseHexMeta(JSON.parse(readFileSync(new URL(`${name}.json`, dataDir), 'utf8')))
    const bytes = await gunzipIfNeeded(new Uint8Array(readFileSync(new URL(`${name}.bin.gz`, dataDir))))
    const table = decodeHexes(fileMeta, bytes)
    expect(table.resolution).toBe(resolution)
    expect(table.cells).toHaveLength(fileMeta.count)
    const index = table.cells.indexOf(latLngToCell(37.4457, -122.1617, resolution))
    const transit = distanceAt(table, AMENITIES.indexOf('transit'), index)
    // About 510 m in a straight line, and longer on the streets.
    expect(transit).toBeGreaterThan(500)
    expect(transit).toBeLessThan(900)
  })
})

describe('findCellIndex', () => {
  const cells = ['8a2830828007fff', '8a283082800ffff', '8a2830828017fff', '8a283082801ffff']

  it('finds each cell of a sorted list', () => {
    expect(cells.map((cell) => findCellIndex(cells, cell))).toEqual([0, 1, 2, 3])
  })

  it('returns -1 for a cell that is not there', () => {
    expect(findCellIndex(cells, '8a2830828027fff')).toBe(-1)
    expect(findCellIndex(cells, '0')).toBe(-1)
  })

  it('returns -1 for an empty list', () => {
    expect(findCellIndex([], '8a2830828007fff')).toBe(-1)
  })
})

describe('decodeAddressCounts', () => {
  it('reads little-endian 16-bit counts', () => {
    expect(Array.from(decodeAddressCounts(Uint8Array.of(1, 0, 0, 1, 255, 255), 3))).toEqual([1, 256, 65535])
  })

  it('rejects the wrong length', () => {
    expect(() => decodeAddressCounts(new Uint8Array(3), 2)).toThrow(/expected 4/)
  })
})
