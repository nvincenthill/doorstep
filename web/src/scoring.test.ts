import { describe, expect, it } from 'vitest'

import { makeAvoidTable } from './avoid-table-fixture'
import { makeHexTable } from './hex-table-fixture'
import { ALL_MATCH_COLOR, NO_MATCH_COLOR, countMatches, countMet, fillColorExpression, partialColors, radiusFor, summarize } from './scoring'
import { themeValue } from './theme'

const fullColor = themeValue(ALL_MATCH_COLOR.light, ALL_MATCH_COLOR.dark)

const table = makeHexTable(
  ['all', 'some', 'none'],
  [{ grocery: 100, gym: 200, coffee: 300, park: 400, pharmacy: 900, library: 900 }, { grocery: 100, park: 450 }, {}],
)
// The first hexagon is 900 m from a freeway. The second is inside an airport.
const avoidTable = makeAvoidTable([{ freeway: 900 }, { airport: 0 }, {}])
const noAvoid = { avoid: [], avoidRadius: 1000, maxCommute: null, radiusOverrides: {} } as const
const fourAmenities = { amenities: ['grocery', 'gym', 'coffee', 'park'] as const, radius: 500, ...noAvoid }

describe('radiusFor', () => {
  it('uses the amenity limit before the default', () => {
    const selection = { ...fourAmenities, radiusOverrides: { coffee: 250 } }
    expect(radiusFor(selection, 'coffee')).toBe(250)
    expect(radiusFor(selection, 'gym')).toBe(500)
  })
})

describe('an amenity with its own limit', () => {
  const strictCoffee = { ...fourAmenities, radiusOverrides: { coffee: 250 } }

  it('counts that amenity against its own limit only', () => {
    expect(countMet(table, 0, strictCoffee)).toBe(3)
    expect(countMet(table, 0, { ...fourAmenities, radiusOverrides: { coffee: 300 } })).toBe(4)
  })

  it('can be longer than the default', () => {
    expect(countMet(table, 1, { ...fourAmenities, radius: 400, radiusOverrides: { park: 450 } })).toBe(2)
  })

  it('uses the same limit in the map expression', () => {
    expect(JSON.stringify(fillColorExpression(strictCoffee))).toContain('["<=",["get","coffee"],250]')
    expect(JSON.stringify(fillColorExpression(strictCoffee))).toContain('["<=",["get","gym"],500]')
  })
})

describe('countMet', () => {
  it('counts the selected amenities within the radius', () => {
    expect(countMet(table, 0, fourAmenities)).toBe(4)
    expect(countMet(table, 1, fourAmenities)).toBe(2)
  })

  it('includes a distance equal to the radius', () => {
    expect(countMet(table, 0, { amenities: ['park'], radius: 400, ...noAvoid })).toBe(1)
    expect(countMet(table, 0, { amenities: ['park'], radius: 399, ...noAvoid })).toBe(0)
  })

  it('never counts the too-far code at the largest radius', () => {
    expect(countMet(table, 2, { amenities: ['park'], radius: 1500, ...noAvoid })).toBe(0)
  })

  it('returns zero with no selection', () => {
    expect(countMet(table, 0, { amenities: [], radius: 500, ...noAvoid })).toBe(0)
  })
})

describe('countMatches', () => {
  it('splits hexes into all and some', () => {
    expect(countMatches(table, avoidTable, fourAmenities)).toEqual({ all: 1, some: 1 })
  })

  it('counts nothing with no selection', () => {
    expect(countMatches(table, avoidTable, { amenities: [], radius: 500, ...noAvoid })).toEqual({ all: 0, some: 0 })
  })

  it('counts nothing in an empty table', () => {
    expect(countMatches(makeHexTable([], []), makeAvoidTable([]), fourAmenities)).toEqual({ all: 0, some: 0 })
  })
})

describe('countMatches with a commute limit', () => {
  const commute = Uint8Array.of(30, 31, 91)

  it('keeps a commute equal to the limit and drops a longer one', () => {
    expect(countMatches(table, avoidTable, { ...fourAmenities, maxCommute: 30 }, commute)).toEqual({ all: 1, some: 0 })
    expect(countMatches(table, avoidTable, { ...fourAmenities, maxCommute: 29 }, commute)).toEqual({ all: 0, some: 0 })
  })

  it('works with no other filter', () => {
    const selection = { ...fourAmenities, amenities: [], maxCommute: 90 }
    expect(countMatches(table, avoidTable, selection, commute)).toEqual({ all: 2, some: 0 })
  })
})

describe('summarize', () => {
  const addressCounts = Uint16Array.of(30, 7, 2)

  it('adds the addresses of the full matches only', () => {
    expect(summarize(table, avoidTable, fourAmenities, addressCounts, null)).toEqual({
      counts: { all: 1, some: 1 },
      addresses: 30,
    })
  })

  it('removes the addresses of a hexagon that is too close', () => {
    expect(summarize(table, avoidTable, { ...fourAmenities, avoid: ['freeway'] }, addressCounts, null).addresses).toBe(0)
  })

  it('counts no addresses with no selection', () => {
    const none = { amenities: [], radius: 500, ...noAvoid }
    expect(summarize(table, avoidTable, none, addressCounts, null)).toEqual({ counts: { all: 0, some: 0 }, addresses: 0 })
  })
})

describe('countMatches with avoid types', () => {
  it('does not count a hexagon that is too close', () => {
    expect(countMatches(table, avoidTable, { ...fourAmenities, avoid: ['freeway'] })).toEqual({ all: 0, some: 1 })
    expect(countMatches(table, avoidTable, { ...fourAmenities, avoid: ['airport'] })).toEqual({ all: 1, some: 0 })
    expect(countMatches(table, avoidTable, { ...fourAmenities, avoid: ['airport', 'freeway'] })).toEqual({ all: 0, some: 0 })
  })

  it('accepts a distance equal to the avoid radius', () => {
    const selection = { ...fourAmenities, avoid: ['freeway'] as const }
    expect(countMatches(table, avoidTable, { ...selection, avoidRadius: 900 }).all).toBe(1)
    expect(countMatches(table, avoidTable, { ...selection, avoidRadius: 901 }).all).toBe(0)
  })

  it('counts each hexagon that passes when no amenity is selected', () => {
    const selection = { ...fourAmenities, amenities: [], avoid: ['airport'] as const, avoidRadius: 5000 }
    expect(countMatches(table, avoidTable, selection)).toEqual({ all: 2, some: 0 })
  })
})

describe('partialColors', () => {
  it('gives one color for each partial score', () => {
    expect(partialColors(4)).toHaveLength(3)
    expect(partialColors(8)).toHaveLength(7)
  })

  it('distinguishes every partial score and the full match at maximum selection', () => {
    const colors = [...partialColors(8), ALL_MATCH_COLOR]
    expect(new Set(colors.map((color) => color.light)).size).toBe(8)
    expect(new Set(colors.map((color) => color.dark)).size).toBe(8)
    expect(ALL_MATCH_COLOR).toEqual({ light: '#007343', dark: '#4af39a' })
  })

  it('gives no partial colors for one amenity', () => {
    expect(partialColors(1)).toEqual([])
    expect(partialColors(0)).toEqual([])
  })

  it('increases contrast in both themes', () => {
    const colors = partialColors(4)
    expect(colors[0]).toEqual({ light: '#cce3fd', dark: '#3666b3' })
    expect(colors[colors.length - 1]).toEqual({ light: '#519ced', dark: '#69bbff' })
  })
})

describe('fillColorExpression', () => {
  it('is transparent with no selection', () => {
    expect(fillColorExpression({ amenities: [], radius: 500, ...noAvoid })).toBe(NO_MATCH_COLOR)
  })

  it('uses the single term directly for one amenity', () => {
    expect(fillColorExpression({ amenities: ['park'], radius: 500, ...noAvoid })).toEqual([
      'match',
      ['case', ['<=', ['get', 'park'], 500], 1, 0],
      1,
      fullColor,
      0,
      NO_MATCH_COLOR,
      NO_MATCH_COLOR,
    ])
  })

  it('sums the terms and adds partial stops for many amenities', () => {
    const expression = fillColorExpression({ amenities: ['grocery', 'gym', 'coffee'], radius: 800, ...noAvoid })
    expect(JSON.stringify(expression)).toContain('["match",["+",')
    expect(expression).toContainEqual(fullColor)
    expect(expression).toContainEqual(themeValue('#cce3fd', '#3666b3'))
    expect(expression).toContainEqual(themeValue('#519ced', '#69bbff'))
  })

  it('hides the hexagons that are too close to an avoid type', () => {
    const selection = { amenities: ['park'] as const, radius: 500, avoid: ['airport', 'school'] as const, avoidRadius: 2000, maxCommute: null, radiusOverrides: {} }
    expect(fillColorExpression(selection)).toEqual([
      'case',
      ['any', ['<', ['get', 'avoid_airport'], 2000], ['<', ['get', 'avoid_school'], 2000]],
      NO_MATCH_COLOR,
      fillColorExpression({ ...selection, avoid: [] }),
    ])
  })

  it('hides the hexagons with a commute that is too long', () => {
    const selection = { amenities: [], radius: 500, ...noAvoid, maxCommute: 45 }
    expect(fillColorExpression(selection)).toEqual([
      'case',
      ['any', ['>', ['get', 'commute'], 45]],
      NO_MATCH_COLOR,
      fullColor,
    ])
  })

  it('uses the full-match color when only avoid types are selected', () => {
    const expression = fillColorExpression({ ...noAvoid, amenities: [], radius: 500, avoid: ['airport'] })
    expect(expression).toEqual(['case', ['any', ['<', ['get', 'avoid_airport'], 1000]], NO_MATCH_COLOR, fullColor])
  })
})
