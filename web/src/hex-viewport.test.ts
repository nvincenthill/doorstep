import { cellToBoundary, latLngToCell } from 'h3-js'
import { describe, expect, it } from 'vitest'

import { makeHexTable } from './hex-table-fixture'
import { cellBounds, computeCenters, containsBounds, indexesInBounds, padBounds, shouldReloadDetail } from './hex-viewport'

const sf = latLngToCell(37.7615, -122.4216, 10)
const oakland = latLngToCell(37.8044, -122.2712, 10)
const centers = computeCenters(makeHexTable([sf, oakland], [{}, {}]))
const sfView = { west: -122.45, south: 37.74, east: -122.4, north: 37.78 }

describe('indexesInBounds', () => {
  it('keeps only the hexes with a center inside the bounds', () => {
    expect(Array.from(indexesInBounds(centers, sfView))).toEqual([0])
  })

  it('is empty for an area with no hexes', () => {
    expect(indexesInBounds(centers, { west: 0, south: 0, east: 1, north: 1 })).toHaveLength(0)
  })
})

describe('cellBounds', () => {
  it.each([9, 10])('is the smallest rectangle around a resolution %i hexagon', (resolution) => {
    const cell = latLngToCell(37.7615, -122.4216, resolution)
    const { west, south, east, north } = cellBounds(cell)
    const corners = cellToBoundary(cell)
    expect(corners.every(([lat, lon]) => lat >= south && lat <= north && lon >= west && lon <= east)).toBe(true)
    expect(corners.some(([, lon]) => lon === west)).toBe(true)
    expect(corners.some(([, lon]) => lon === east)).toBe(true)
    expect(corners.some(([lat]) => lat === south)).toBe(true)
    expect(corners.some(([lat]) => lat === north)).toBe(true)
  })
})

describe('padBounds', () => {
  it('grows each side by the fraction of the size', () => {
    expect(padBounds({ west: 0, south: 0, east: 2, north: 4 }, 0.5)).toEqual({ west: -1, south: -2, east: 3, north: 6 })
  })
})

describe('containsBounds', () => {
  it('accepts equal and inner bounds and rejects overlap', () => {
    expect(containsBounds(sfView, sfView)).toBe(true)
    expect(containsBounds(padBounds(sfView, 0.5), sfView)).toBe(true)
    expect(containsBounds(sfView, { ...sfView, east: -122.3 })).toBe(false)
  })
})

describe('shouldReloadDetail', () => {
  it('does nothing below the detail zoom', () => {
    expect(shouldReloadDetail(11, 12.5, sfView, null)).toBe(false)
  })

  it('loads the first time and when the view leaves the loaded area', () => {
    expect(shouldReloadDetail(13, 12.5, sfView, null)).toBe(true)
    expect(shouldReloadDetail(13, 12.5, { ...sfView, east: -122.3 }, sfView)).toBe(true)
  })

  it('keeps the data while the view stays inside the loaded area', () => {
    expect(shouldReloadDetail(14, 12.5, sfView, padBounds(sfView, 0.5))).toBe(false)
  })
})
