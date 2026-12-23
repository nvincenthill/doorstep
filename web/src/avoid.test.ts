import { describe, expect, it } from 'vitest'

import { avoidKey, toggleAvoidType } from './avoid'

describe('toggleAvoidType', () => {
  it('adds a type in the canonical order', () => {
    expect(toggleAvoidType(['school', 'airport'], 'freeway')).toEqual(['airport', 'freeway', 'school'])
  })

  it('removes a selected type', () => {
    expect(toggleAvoidType(['airport'], 'airport')).toEqual([])
  })
})

describe('avoidKey', () => {
  it('keeps the avoid school apart from the amenity school', () => {
    expect(avoidKey('school')).toBe('avoid_school')
  })
})
