import { describe, expect, it } from 'vitest'

import { makeHexTable } from './hex-table-fixture'
import { ALL_MATCH_COLOR, NO_MATCH_COLOR, countMatches, countMet, fillColorExpression, partialColors } from './scoring'

// Order: grocery, gym, coffee, park, pharmacy, school, transit, library
const table = makeHexTable(
  ['all', 'some', 'none'],
  [
    [100, 200, 300, 400, 900, 900, 1510, 900],
    [100, 1510, 1510, 450, 1510, 1510, 1510, 1510],
    [1510, 1510, 1510, 1510, 1510, 1510, 1510, 1510],
  ],
)
const fourAmenities = { amenities: ['grocery', 'gym', 'coffee', 'park'] as const, radius: 500 }

describe('countMet', () => {
  it('counts the selected amenities within the radius', () => {
    expect(countMet(table, 0, fourAmenities)).toBe(4)
    expect(countMet(table, 1, fourAmenities)).toBe(2)
  })

  it('includes a distance equal to the radius', () => {
    expect(countMet(table, 0, { amenities: ['park'], radius: 400 })).toBe(1)
    expect(countMet(table, 0, { amenities: ['park'], radius: 399 })).toBe(0)
  })

  it('never counts the too-far code at the largest radius', () => {
    expect(countMet(table, 2, { amenities: ['park'], radius: 1500 })).toBe(0)
  })

  it('returns zero with no selection', () => {
    expect(countMet(table, 0, { amenities: [], radius: 500 })).toBe(0)
  })
})

describe('countMatches', () => {
  it('splits hexes into all and some', () => {
    expect(countMatches(table, fourAmenities)).toEqual({ all: 1, some: 1 })
  })

  it('counts nothing with no selection', () => {
    expect(countMatches(table, { amenities: [], radius: 500 })).toEqual({ all: 0, some: 0 })
  })

  it('counts nothing in an empty table', () => {
    expect(countMatches(makeHexTable([], []), fourAmenities)).toEqual({ all: 0, some: 0 })
  })
})

describe('partialColors', () => {
  it('gives one color for each partial score', () => {
    expect(partialColors(4)).toHaveLength(3)
    expect(partialColors(8)).toHaveLength(7)
  })

  it('gives no partial colors for one amenity', () => {
    expect(partialColors(1)).toEqual([])
    expect(partialColors(0)).toEqual([])
  })

  it('goes from light to dark', () => {
    const colors = partialColors(4)
    expect(colors[0]).toBe('#cce3fd')
    expect(colors[colors.length - 1]).toBe('#519ced')
  })
})

describe('fillColorExpression', () => {
  it('is transparent with no selection', () => {
    expect(fillColorExpression({ amenities: [], radius: 500 })).toBe(NO_MATCH_COLOR)
  })

  it('uses the single term directly for one amenity', () => {
    expect(fillColorExpression({ amenities: ['park'], radius: 500 })).toEqual([
      'match',
      ['case', ['<=', ['get', 'park'], 500], 1, 0],
      1,
      ALL_MATCH_COLOR,
      0,
      NO_MATCH_COLOR,
      NO_MATCH_COLOR,
    ])
  })

  it('sums the terms and adds partial stops for many amenities', () => {
    const expression = fillColorExpression({ amenities: ['grocery', 'gym', 'coffee'], radius: 800 })
    expect(JSON.stringify(expression)).toContain('["match",["+",')
    expect(expression).toContain(ALL_MATCH_COLOR)
    expect(expression).toContain('#cce3fd')
    expect(expression).toContain('#519ced')
  })
})
