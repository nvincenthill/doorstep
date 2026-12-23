import { describe, expect, it } from 'vitest'

import { verticalOverflow } from './detail-popup'

describe('verticalOverflow', () => {
  const map = { top: 0, bottom: 800 }

  it('is zero when the popup fits above the bottom margin', () => {
    expect(verticalOverflow({ top: 50, bottom: 500 }, map)).toBe(0)
  })

  it('is zero when the popup touches the margin', () => {
    expect(verticalOverflow({ top: 16, bottom: 760 }, map)).toBe(0)
  })

  it('keeps the last link above the map credit when the popup grows', () => {
    expect(verticalOverflow({ top: 220, bottom: 830 }, map)).toBe(70)
  })

  it('brings the top back into view when the screen height decreases', () => {
    expect(verticalOverflow({ top: -12, bottom: 480 }, map)).toBe(-28)
  })
})
