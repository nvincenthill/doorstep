import { readFileSync } from 'node:fs'

import { latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import {
  addressLabel,
  decodeAddressChunk,
  parseAddressIndex,
  parseAddressText,
  type AddressChunkInfo,
} from './address-binary'
import { AMENITIES } from './amenities'
import { gunzipIfNeeded, walkDistanceAt } from './hex-binary'

const info: AddressChunkInfo = { cell: 'test', count: 2, bounds: { west: -122, south: 37, east: -121, north: 38 } }

function chunkBytes(lonSteps: number[], latSteps: number[], codes: number[]): Uint8Array {
  const positions = new Uint8Array(new Uint16Array([...lonSteps, ...latSteps]).buffer)
  return Uint8Array.from([...positions, ...codes])
}

describe('parseAddressIndex', () => {
  it('reads the chunks and their boxes', () => {
    const index = parseAddressIndex({
      release: 'r',
      amenities: [...AMENITIES],
      distanceStep: 10,
      chunks: [{ cell: 'abc', count: 3, bbox: [-122, 37, -121, 38] }],
    })
    expect(index.chunks).toEqual([{ cell: 'abc', count: 3, bounds: { west: -122, south: 37, east: -121, north: 38 } }])
  })

  it('rejects a different amenity order', () => {
    expect(() =>
      parseAddressIndex({ release: 'r', amenities: [...AMENITIES].reverse(), distanceStep: 10, chunks: [] }),
    ).toThrow(/amenities/)
  })

  it('rejects a box that is not four numbers', () => {
    expect(() =>
      parseAddressIndex({
        release: 'r',
        amenities: [...AMENITIES],
        distanceStep: 10,
        chunks: [{ cell: 'abc', count: 3, bbox: [1, 2] }],
      }),
    ).toThrow(/box/)
  })
})

describe('decodeAddressChunk', () => {
  it('turns the 16-bit steps back into degrees inside the box', () => {
    const codes = AMENITIES.flatMap((_, amenity) => [amenity, 100 + amenity])
    const chunk = decodeAddressChunk(info, 10, chunkBytes([0, 65535], [32768, 65535], codes))
    expect(Array.from(chunk.lon)).toEqual([-122, -121])
    expect(chunk.lat[0]).toBeCloseTo(37.5, 4)
    expect(chunk.lat[1]).toBe(38)
    expect(walkDistanceAt(chunk, AMENITIES.indexOf('grocery'), 1)).toBe(1000)
  })

  it('rejects the wrong length', () => {
    expect(() => decodeAddressChunk(info, 10, new Uint8Array(5))).toThrow(/expected 46/)
  })
})

describe('parseAddressText', () => {
  const text = { streets: ['A St', 'B St'], cities: ['', 'Oakland'], number: ['1', '2A'], street: [1, 0], city: [1, 0] }

  it('makes a label with and without a city', () => {
    const parsed = parseAddressText(text, 2)
    expect(addressLabel(parsed, 0)).toBe('1 B St, Oakland')
    expect(addressLabel(parsed, 1)).toBe('2A A St')
  })

  it('rejects an index past the name list', () => {
    expect(() => parseAddressText({ ...text, street: [2, 0] }, 2)).toThrow(/index/)
  })

  it('rejects the wrong count', () => {
    expect(() => parseAddressText(text, 3)).toThrow(/3 addresses/)
  })
})

// Checks that the pipeline (Python) and the app (TypeScript) agree on the format.
describe('the generated address files', () => {
  it('decode, and 3246 21st St in San Francisco has a grocery store a short walk away', async () => {
    const dataDir = new URL('../public/data/addresses/', import.meta.url)
    const index = parseAddressIndex(JSON.parse(readFileSync(new URL('index.json', dataDir), 'utf8')))
    const cell = latLngToCell(37.7571, -122.4194, 6)
    const entry = index.chunks.find((chunk) => chunk.cell === cell)
    if (entry === undefined) throw new Error(`No chunk for ${cell}`)
    const bytes = await gunzipIfNeeded(new Uint8Array(readFileSync(new URL(`${cell}.bin.gz`, dataDir))))
    const chunk = decodeAddressChunk(entry, index.distanceStep, bytes)
    const text = parseAddressText(JSON.parse(readFileSync(new URL(`${cell}.json`, dataDir), 'utf8')), entry.count)
    const position = Array.from({ length: chunk.count }, (_, i) => i).find(
      (i) => addressLabel(text, i) === '3246 21st St, San Francisco',
    )
    if (position === undefined) throw new Error('Address not found')
    expect(chunk.lat[position]).toBeCloseTo(37.757, 2)
    expect(chunk.lon[position]).toBeCloseTo(-122.419, 2)
    const grocery = walkDistanceAt(chunk, AMENITIES.indexOf('grocery'), position)
    expect(grocery).not.toBeNull()
    expect(grocery).toBeLessThan(600)
  })
})
