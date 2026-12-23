import { readFileSync } from 'node:fs'

import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { AVOID_TYPES } from './avoid'
import { avoidDistanceAt, decodeAvoidTable, nearestAvoidSite, parseAvoidMeta, type AvoidMeta } from './avoid-binary'
import { decodeHexes, gunzipIfNeeded, parseHexMeta } from './hex-binary'

const COUNT = 2
const meta: AvoidMeta = { count: COUNT, distanceStep: 50, tooFarCode: 101, names: ['', 'SFO', 'US 101'] }

// Airport: 100 m from SFO, then too far. Freeway: 0 m from US 101, then 5000 m from an unnamed road.
function encode(): Uint8Array {
  const bytes = new Uint8Array(COUNT * AVOID_TYPES.length * 3).fill(101, 0, COUNT * AVOID_TYPES.length)
  const view = new DataView(bytes.buffer)
  const nameStart = COUNT * AVOID_TYPES.length
  const freeway = AVOID_TYPES.indexOf('freeway') * COUNT
  view.setUint8(0, 2)
  view.setUint16(nameStart, 1, true)
  view.setUint8(freeway, 0)
  view.setUint16(nameStart + freeway * 2, 2, true)
  view.setUint8(freeway + 1, 100)
  return bytes
}

describe('decodeAvoidTable', () => {
  const table = decodeAvoidTable(meta, encode())

  it('decodes distances and names', () => {
    expect(avoidDistanceAt(table, 'airport', 0)).toBe(100)
    expect(nearestAvoidSite(table, 'airport', 0)).toEqual({ name: 'SFO', distance: 100 })
    expect(nearestAvoidSite(table, 'freeway', 0)).toEqual({ name: 'US 101', distance: 0 })
  })

  it('has no site past the limit, and no name for an unnamed site', () => {
    expect(avoidDistanceAt(table, 'airport', 1)).toBe(5050)
    expect(nearestAvoidSite(table, 'airport', 1)).toBeNull()
    expect(nearestAvoidSite(table, 'freeway', 1)).toEqual({ name: null, distance: 5000 })
  })

  it('rejects data with the wrong length', () => {
    expect(() => decodeAvoidTable({ ...meta, count: 3 }, encode())).toThrow(/expected/)
  })
})

describe('parseAvoidMeta', () => {
  it('accepts valid metadata', () => {
    expect(parseAvoidMeta({ ...meta, types: [...AVOID_TYPES] })).toEqual(meta)
  })

  it('rejects a different type order and a missing field', () => {
    expect(() => parseAvoidMeta({ ...meta, types: [...AVOID_TYPES].reverse() })).toThrow(/types/)
    expect(() => parseAvoidMeta({ ...meta, names: [1], types: [...AVOID_TYPES] })).toThrow(/missing/)
    expect(() => parseAvoidMeta(null)).toThrow(/missing/)
  })
})

// Checks that the pipeline (Python) and the app (TypeScript) agree on the format and the cell order.
describe.each([
  { resolution: 9, hexFile: 'hexes-r9', avoidFile: 'avoid-r9' },
  { resolution: 10, hexFile: 'hexes', avoidFile: 'avoid' },
])('the generated data at resolution $resolution', ({ resolution, hexFile, avoidFile }) => {
  it('puts Millbrae close to San Francisco International Airport', async () => {
    const dataDir = new URL('../public/data/', import.meta.url)
    const readMeta = (file: string): unknown => JSON.parse(readFileSync(new URL(`${file}.json`, dataDir), 'utf8'))
    const readBytes = (file: string): Promise<Uint8Array> =>
      gunzipIfNeeded(new Uint8Array(readFileSync(new URL(`${file}.bin.gz`, dataDir))))
    const { cells } = decodeHexes(parseHexMeta(readMeta(hexFile)), await readBytes(hexFile))
    const table = decodeAvoidTable(parseAvoidMeta(readMeta(avoidFile)), await readBytes(avoidFile))
    expect(table.count).toBe(cells.length)
    const cell = latLngToCell(37.6, -122.387, resolution)
    const site = nearestAvoidSite(table, 'airport', cells.indexOf(cell))
    expect(site?.name).toBe('San Francisco International Airport')
    expect(site?.distance).toBeLessThan(1000)
  })
})
