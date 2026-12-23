import { describe, expect, it } from 'vitest'

import type { AmenityDetail } from './hex-detail'
import { addressEstimate, amenityLabel, legText, summaryHeadline, summaryHint, walkMeasurement } from './panel'
import type { Selection } from './scoring'

const empty: Selection = { amenities: [], radius: 500, radiusOverrides: {}, avoid: [], avoidRadius: 1000, maxCommute: null }
const counts = { all: 100, some: 5 }

describe('summaryHeadline', () => {
  it('gives the full match area for amenities, avoid types and both', () => {
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym', 'park'] }, 1)).toBe('100 km²')
    expect(summaryHeadline(counts, { ...empty, avoid: ['airport'] }, 1)).toBe('100 km²')
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym'], avoid: ['airport'] }, 1)).toBe('100 km²')
  })

  it('distinguishes a small match from no match and no selection', () => {
    const selection: Selection = { ...empty, amenities: ['gym'] }
    expect(summaryHeadline({ all: 1, some: 0 }, selection, 0.02)).toBe('< 1 km²')
    expect(summaryHeadline({ all: 0, some: 5 }, selection, 1)).toBe('No full matches')
    expect(summaryHeadline({ all: 0, some: 0 }, empty, 1)).toMatch(/Select/)
  })
})

describe('summaryHint', () => {
  it('suggests a change to the active filters when there are no full matches', () => {
    const none = { all: 0, some: 0 }
    expect(summaryHint(none, { ...empty, amenities: ['gym'] })).toMatch(/longer walk/)
    expect(summaryHint(none, { ...empty, avoid: ['airport'] })).toMatch(/shorter minimum distance/)
    expect(summaryHint(none, { ...empty, maxCommute: 30 })).toMatch(/longer commute/)
    expect(summaryHint(none, empty)).toBe('')
    expect(summaryHint(counts, { ...empty, amenities: ['gym'] })).toBe('')
  })
})

describe('walkMeasurement', () => {
  const coffee: AmenityDetail = {
    amenity: 'coffee',
    nearest: { place: { name: 'Cafe', amenity: 'coffee', lon: -122.4, lat: 37.7 }, distance: 250 },
    walkDistance: 440,
    radius: 500,
    withinRadius: true,
  }

  it('uses the median walk for the distance and time', () => {
    expect(walkMeasurement(coffee)).toEqual({ distance: '440 m', time: '~6 min' })
  })

  it('only gives a time up to the walk limit', () => {
    expect(walkMeasurement({ ...coffee, walkDistance: 1500 })).toEqual({ distance: '1.5 km', time: '~19 min' })
    expect(walkMeasurement({ ...coffee, walkDistance: null })).toEqual({ distance: '> 1.5 km' })
  })

  it('gives the walk distance before the place names load', () => {
    expect(walkMeasurement({ ...coffee, nearest: null })).toEqual({ distance: '440 m', time: '~6 min' })
  })
})

describe('amenityLabel', () => {
  const coffee: AmenityDetail = { amenity: 'coffee', nearest: null, walkDistance: 440, radius: 500, withinRadius: true }

  it('shows an own limit next to the name', () => {
    expect(amenityLabel({ ...coffee, radius: 300 }, 500)).toBe('Coffee · up to 300 m')
  })

  it('shows only the name with the default limit', () => {
    expect(amenityLabel(coffee, 500)).toBe('Coffee')
  })
})

describe('legText', () => {
  it('names each kind of leg', () => {
    expect(legText({ kind: 'walk', minutes: 10, line: null })).toBe('Walk 10 min')
    expect(legText({ kind: 'wait', minutes: 5, line: 'BART Yellow' })).toBe('Wait 5 min')
    expect(legText({ kind: 'ride', minutes: 20, line: 'BART Yellow' })).toBe('BART Yellow 20 min')
    expect(legText({ kind: 'drive', minutes: 8, line: null })).toBe('Drive 8 min')
  })
})

describe('addressEstimate', () => {
  it('rounds to two significant digits', () => {
    expect(addressEstimate(212_345)).toBe('About 210,000 addresses')
    expect(addressEstimate(87)).toBe('About 87 addresses')
    expect(addressEstimate(1)).toBe('About 1 address')
  })

  it('is empty with no addresses', () => {
    expect(addressEstimate(0)).toBe('')
  })
})
