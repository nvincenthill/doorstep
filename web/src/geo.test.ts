import { describe, expect, it } from 'vitest'

import { distanceMeters, formatDistance, walkMinutes } from './geo'

describe('distanceMeters', () => {
  it('is zero for the same point', () => {
    expect(distanceMeters(-122.4, 37.7, -122.4, 37.7)).toBe(0)
  })

  it('matches a known distance within half a percent', () => {
    // Haversine distance between these two SF points is about 1,046 m.
    expect(Math.abs(distanceMeters(-122.4194, 37.7749, -122.4094, 37.78) - 1046) / 1046).toBeLessThan(0.005)
  })
})

describe('formatDistance', () => {
  it('rounds short distances to 10 m', () => {
    expect(formatDistance(138)).toBe('140 m')
  })

  it('switches to km at 1000 m', () => {
    expect(formatDistance(999)).toBe('1000 m')
    expect(formatDistance(1000)).toBe('1.0 km')
  })

  it('keeps the distance steps on both sides of a radius above 1 km', () => {
    expect(formatDistance(1040)).toBe('1.04 km')
    expect(formatDistance(1050)).toBe('1.05 km')
    expect(formatDistance(1060)).toBe('1.06 km')
    expect(formatDistance(1100)).toBe('1.1 km')
  })
})

describe('walkMinutes', () => {
  it('uses about 80 m per minute and never returns zero', () => {
    expect(walkMinutes(500)).toBe(6)
    expect(walkMinutes(10)).toBe(1)
  })
})
