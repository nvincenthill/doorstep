import { describe, expect, it } from 'vitest'

import type { HexRecord } from './data'
import { ALL_MATCH_COLOR, NO_MATCH_COLOR, countMatches, countMet, fillColorExpression, partialColors } from './scoring'

// Order: grocery, gym, coffee, park, pharmacy, school, transit, library
const nearAll: HexRecord = { cell: 'a', distances: [100, 200, 300, 400, 900, 900, 1501, 900] }
const nearSome: HexRecord = { cell: 'b', distances: [100, 1501, 1501, 450, 1501, 1501, 1501, 1501] }
const nearNone: HexRecord = { cell: 'c', distances: [1501, 1501, 1501, 1501, 1501, 1501, 1501, 1501] }

describe('countMet', () => {
  it('counts the selected amenities within the radius', () => {
    expect(countMet(nearAll, { amenities: ['grocery', 'gym', 'coffee', 'park'], radius: 500 })).toBe(4)
    expect(countMet(nearSome, { amenities: ['grocery', 'gym', 'coffee', 'park'], radius: 500 })).toBe(2)
  })

  it('includes a distance equal to the radius', () => {
    expect(countMet(nearAll, { amenities: ['park'], radius: 400 })).toBe(1)
    expect(countMet(nearAll, { amenities: ['park'], radius: 399 })).toBe(0)
  })

  it('returns zero with no selection', () => {
    expect(countMet(nearAll, { amenities: [], radius: 500 })).toBe(0)
  })
})

describe('countMatches', () => {
  it('splits hexes into all and some', () => {
    const selection = { amenities: ['grocery', 'gym', 'coffee', 'park'] as const, radius: 500 }
    expect(countMatches([nearAll, nearSome, nearNone], selection)).toEqual({ all: 1, some: 1 })
  })

  it('counts nothing with no selection', () => {
    expect(countMatches([nearAll, nearSome], { amenities: [], radius: 500 })).toEqual({ all: 0, some: 0 })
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
