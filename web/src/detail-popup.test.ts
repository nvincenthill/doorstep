import { describe, expect, it } from 'vitest'

import { searchOffset, verticalOverflow } from './detail-popup'

describe('searchOffset', () => {
  it('accounts for the sidebar and its left margin', () => {
    expect(searchOffset({ left: 16, right: 356, height: 700 })).toEqual([178, 0])
  })

  it('moves the result above the bottom sheet', () => {
    expect(searchOffset({ left: 0, right: 375, height: 390 })).toEqual([0, -195])
  })
})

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
