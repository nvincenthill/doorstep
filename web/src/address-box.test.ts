import { describe, expect, it } from 'vitest'

import { findAddress, type AddressSource } from './address-box'
import { createChunkCache } from './address-loader'
import { parseStreetIndex } from './address-search'

const bounds = { west: -123, south: 37, east: -122, north: 38 }
const infos = ['a', 'b'].map((cell) => ({ cell, count: 1, bounds }))
const numberOf: Readonly<Record<string, string>> = { a: '100', b: '900' }

const source: AddressSource = {
  index: { release: 'test', distanceStep: 10, chunks: infos },
  chunks: createChunkCache(
    (info) =>
      Promise.resolve({
        chunk: {
          cell: info.cell,
          count: 1,
          distanceStep: 10,
          lon: Float64Array.of(-122.4),
          lat: Float64Array.of(37.7),
          codes: new Uint8Array(0),
        },
        text: { streets: ['Market St'], cities: ['San Francisco'], number: [numberOf[info.cell] ?? ''], street: [0], city: [0] },
      }),
    4,
  ),
  loadStreets: () =>
    Promise.resolve(parseStreetIndex({ cities: ['San Francisco'], streets: [['Market St', 0, [0, 1]], ['Empty St', 0, []]] })),
}

describe('findAddress', () => {
  it('finds the exact number in a later chunk of the street', async () => {
    expect(await findAddress(source, '900 market street')).toEqual({
      found: { chunk: 'b', index: 0, label: '900 Market St, San Francisco', position: { lon: -122.4, lat: 37.7 } },
      message: '',
    })
  })

  it('says when it uses the nearest number', async () => {
    const { found, message } = await findAddress(source, '120 Market St')
    expect(found?.label).toBe('100 Market St, San Francisco')
    expect(message).toMatch(/No 120 on Market St/)
  })

  it('uses the nearest number across the whole street and keeps the first match on a tie', async () => {
    expect((await findAddress(source, '898 Market St')).found?.label).toBe('900 Market St, San Francisco')
    expect((await findAddress(source, '500 Market St')).found?.label).toBe('100 Market St, San Francisco')
    expect((await findAddress(source, 'Market St')).found?.label).toBe('100 Market St, San Francisco')
  })

  it('explains a street with no match and a street with no address', async () => {
    expect(await findAddress(source, 'Nowhere Rd')).toMatchObject({ found: null, message: expect.stringContaining('No street matches') })
    expect(await findAddress(source, 'Empty St')).toMatchObject({ found: null, message: expect.stringContaining('No address found') })
  })
})
