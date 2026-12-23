import { describe, expect, it } from 'vitest'

import { bottomOverflow } from './detail-popup'

describe('bottomOverflow', () => {
  it('is zero when the popup fits above the bottom margin', () => {
    expect(bottomOverflow(500, 800)).toBe(0)
  })

  it('is zero when the popup touches the margin', () => {
    expect(bottomOverflow(784, 800)).toBe(0)
  })

  it('gives the distance to move, with the margin', () => {
    expect(bottomOverflow(830, 800)).toBe(46)
  })
})
