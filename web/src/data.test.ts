import { describe, expect, it } from 'vitest'

import { AMENITIES } from './amenities'
import { parseHexFile, parsePlacesFile } from './data'

const distances = AMENITIES.map(() => 100)

describe('parseHexFile', () => {
  it('parses a valid file', () => {
    const file = parseHexFile({ release: 'r', distanceCap: 1501, amenities: [...AMENITIES], hexes: [['89283082803ffff', ...distances]] })
    expect(file.hexes).toEqual([{ cell: '89283082803ffff', distances }])
  })

  it('rejects a different amenity order', () => {
    const swapped = [...AMENITIES].reverse()
    expect(() => parseHexFile({ release: 'r', distanceCap: 1501, amenities: swapped, hexes: [] })).toThrow(/amenities/)
  })

  it('rejects a short row and a bad distance', () => {
    const base = { release: 'r', distanceCap: 1501, amenities: [...AMENITIES] }
    expect(() => parseHexFile({ ...base, hexes: [['x', 1, 2]] })).toThrow(/length/)
    expect(() => parseHexFile({ ...base, hexes: [['x', ...distances.slice(1), 'far']] })).toThrow(/types/)
  })

  it('rejects input that is not an object', () => {
    expect(() => parseHexFile(null)).toThrow()
    expect(() => parseHexFile([])).toThrow()
  })
})

describe('parsePlacesFile', () => {
  it('parses a valid file', () => {
    const file = parsePlacesFile({ release: 'r', places: [['Blue Bottle', 'coffee', -122.4, 37.7]] })
    expect(file.places).toEqual([{ name: 'Blue Bottle', amenity: 'coffee', lon: -122.4, lat: 37.7 }])
  })

  it('rejects an unknown amenity', () => {
    expect(() => parsePlacesFile({ release: 'r', places: [['Bar', 'bar', -122.4, 37.7]] })).toThrow(/types/)
  })

  it('accepts an empty list', () => {
    expect(parsePlacesFile({ release: 'r', places: [] }).places).toEqual([])
  })
})
