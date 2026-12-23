import { describe, expect, it } from 'vitest'

import type { AmenityDetail } from './hex-detail'
import { summaryHeadline, walkMeasurement } from './panel'
import type { Selection } from './scoring'

const empty: Selection = { amenities: [], radius: 500, avoid: [], avoidRadius: 1000 }
const counts = { all: 100, some: 5 }

describe('summaryHeadline', () => {
  it('describes amenities, avoid types and both', () => {
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym', 'park'] }, 1)).toBe('100 km² has all 2')
    expect(summaryHeadline(counts, { ...empty, avoid: ['airport'] }, 1)).toBe('100 km² is far enough away')
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym'], avoid: ['airport'] }, 1)).toBe(
      '100 km² has all 1 and avoids 1',
    )
  })

  it('gives a next step when nothing is selected or nothing passes', () => {
    expect(summaryHeadline({ all: 0, some: 0 }, empty, 1)).toMatch(/Select/)
    expect(summaryHeadline({ all: 0, some: 0 }, { ...empty, amenities: ['gym'] }, 1)).toMatch(/larger radius/)
    expect(summaryHeadline({ all: 0, some: 0 }, { ...empty, avoid: ['airport'] }, 1)).toMatch(/shorter distance/)
  })
})

describe('walkMeasurement', () => {
  const coffee: AmenityDetail = {
    amenity: 'coffee',
    nearest: { place: { name: 'Cafe', amenity: 'coffee', lon: -122.4, lat: 37.7 }, distance: 250 },
    walkDistance: 440,
    withinRadius: true,
  }

  it('uses the median walk for the distance and time', () => {
    expect(walkMeasurement(coffee)).toEqual({ distance: '440 m', time: '~6 min' })
  })

  it('only gives a time up to the walk limit', () => {
    expect(walkMeasurement({ ...coffee, walkDistance: 1500 })).toEqual({ distance: '1.5 km', time: '~19 min' })
    expect(walkMeasurement({ ...coffee, walkDistance: null })).toEqual({ distance: '> 1.5 km' })
  })

  it('omits both values when there is no place in the data', () => {
    expect(walkMeasurement({ ...coffee, nearest: null, walkDistance: null })).toEqual({ distance: '' })
  })
})
