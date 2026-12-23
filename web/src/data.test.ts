import { describe, expect, it } from 'vitest'

import { parsePlacesFile } from './data'

describe('parsePlacesFile', () => {
  it('parses a valid file', () => {
    const file = parsePlacesFile({ release: 'r', places: [['Blue Bottle', 'coffee', -122.4, 37.7]] })
    expect(file.places).toEqual([{ name: 'Blue Bottle', amenity: 'coffee', lon: -122.4, lat: 37.7 }])
  })

  it('rejects an unknown amenity', () => {
    expect(() => parsePlacesFile({ release: 'r', places: [['Club', 'nightclub', -122.4, 37.7]] })).toThrow(/types/)
  })

  it('accepts an empty list', () => {
    expect(parsePlacesFile({ release: 'r', places: [] }).places).toEqual([])
  })
})
