import { describe, expect, it } from 'vitest'

import type { Selection } from './scoring'
import { selectAmenity, selectAvoidType } from './selection'

const empty: Selection = { amenities: [], radius: 500, avoid: [], avoidRadius: 1000, maxCommute: null }

describe('selectAmenity', () => {
  it('toggles the amenity and keeps the other avoid types', () => {
    const next = selectAmenity({ ...empty, avoid: ['airport'] }, 'gym')
    expect(next).toEqual({ ...empty, amenities: ['gym'], avoid: ['airport'] })
    expect(selectAmenity(next, 'gym').amenities).toEqual([])
  })

  it('clears school from the avoid list', () => {
    expect(selectAmenity({ ...empty, avoid: ['school'] }, 'school')).toEqual({ ...empty, amenities: ['school'] })
  })
})

describe('selectAvoidType', () => {
  it('toggles the type and keeps the amenities', () => {
    const next = selectAvoidType({ ...empty, amenities: ['gym'] }, 'freeway')
    expect(next).toEqual({ ...empty, amenities: ['gym'], avoid: ['freeway'] })
    expect(selectAvoidType(next, 'freeway').avoid).toEqual([])
  })

  it('clears school from the amenities', () => {
    expect(selectAvoidType({ ...empty, amenities: ['school'] }, 'school')).toEqual({ ...empty, avoid: ['school'] })
  })
})
