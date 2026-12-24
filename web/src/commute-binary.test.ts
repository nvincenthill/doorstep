import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { decodeHomes, decodeStreets, decodeTransit, groupByKey, parseCommuteMeta } from './commute-binary'
import { isRailLine } from './commute-search'

const META = {
  bounds: [-123, 37, -122, 38],
  walkMetersPerMinute: 80,
  speedsKmh: [90, 22],
  nodeCount: 3,
  edgeCount: 2,
  stopCount: 2,
  rideCount: 1,
  detailCount: 1,
  overviewCount: 1,
  lines: ['BART Blue'],
}

function bytesOf(...columns: ReadonlyArray<Uint8Array | Uint16Array | Uint32Array | Int32Array>): Uint8Array {
  return Uint8Array.from(columns.flatMap((column) => Array.from(new Uint8Array(column.buffer))))
}

describe('parseCommuteMeta', () => {
  it('reads the metadata', () => {
    const meta = parseCommuteMeta(META)
    expect(meta.bounds).toEqual({ west: -123, south: 37, east: -122, north: 38 })
    expect(meta.lines).toEqual(['BART Blue'])
  })

  it.each([
    ['no object', null],
    ['no counts', { ...META, nodeCount: undefined }],
    ['a wrong speed', { ...META, speedsKmh: [0] }],
    ['wrong bounds', { ...META, bounds: [1, 2, 3] }],
  ])('refuses %s', (_, json) => {
    expect(() => parseCommuteMeta(json)).toThrow('Commute data')
  })
})

describe('groupByKey', () => {
  it('puts the items of each key together', () => {
    const groups = groupByKey(Uint32Array.of(2, 0, 2), 3)
    expect(Array.from(groups.offsets)).toEqual([0, 1, 1, 3])
    expect(Array.from(groups.items)).toEqual([1, 0, 2])
  })
})

describe('decodeStreets', () => {
  const meta = parseCommuteMeta(META)
  const bytes = bytesOf(
    Uint16Array.of(1, 2, 3),
    Uint16Array.of(4, 5, 6),
    Uint8Array.of(1, 0, 1),
    Int32Array.of(2, -1),
    Uint16Array.of(100, 300),
    Uint8Array.of(16, 49),
  )

  it('reads the edges, with a negative step to the end node', () => {
    const streets = decodeStreets(meta, bytes)
    expect(Array.from(streets.lat)).toEqual([4, 5, 6])
    expect(Array.from(streets.start)).toEqual([0, 2])
    expect(Array.from(streets.end)).toEqual([2, 1])
    expect(Array.from(streets.meters)).toEqual([100, 300])
    expect(Array.from(streets.flags)).toEqual([16, 49])
  })

  it('refuses a file with the wrong size', () => {
    expect(() => decodeStreets(meta, bytes.subarray(1))).toThrow('commute-streets')
  })
})

describe('decodeTransit', () => {
  it('reads the stops and the rides', () => {
    const transit = decodeTransit(
      parseCommuteMeta(META),
      bytesOf(
        Uint32Array.of(2, 0),
        Uint16Array.of(10, 20),
        Uint16Array.of(300, 900),
        Uint16Array.of(0, 0),
        Uint32Array.of(0),
        Uint32Array.of(1),
        Uint16Array.of(240),
      ),
    )
    expect(Array.from(transit.stopNode)).toEqual([2, 0])
    expect(Array.from(transit.waitSeconds)).toEqual([300, 900])
    expect(Array.from(transit.rideStart)).toEqual([0])
    expect(Array.from(transit.rideSeconds)).toEqual([240])
    expect(Array.from(transit.ridesByEnd.offsets)).toEqual([0, 0, 1])
  })
})

describe('decodeHomes', () => {
  it('reads the street node of each hexagon', () => {
    const homes = decodeHomes(bytesOf(Uint32Array.of(7, 9), Uint16Array.of(12, 34)), 2)
    expect(Array.from(homes.node)).toEqual([7, 9])
    expect(Array.from(homes.meters)).toEqual([12, 34])
  })

  it('refuses a file for a different grid', () => {
    expect(() => decodeHomes(new Uint8Array(6), 2)).toThrow('commute-hexes')
  })
})

// Checks that the pipeline still names the rail lines the way that the app expects.
describe('the generated commute metadata', () => {
  it('has BART and Caltrain lines', () => {
    const meta = parseCommuteMeta(JSON.parse(readFileSync(new URL('../public/data/commute.json', import.meta.url), 'utf8')))
    const rail = meta.lines.filter(isRailLine)
    expect(rail.some((line) => line.startsWith('BART'))).toBe(true)
    expect(rail.some((line) => line.startsWith('Caltrain'))).toBe(true)
  })
})
