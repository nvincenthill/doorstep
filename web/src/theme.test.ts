import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadTheme, saveTheme, themeValue, themedLayer } from './theme'

afterEach(() => vi.unstubAllGlobals())

describe('theme preference', () => {
  it.each([null, 'dark', 'other'])('defaults to dark for %s', (value) => {
    vi.stubGlobal('localStorage', { getItem: () => value })
    expect(loadTheme()).toBe('dark')
  })

  it('saves and restores the explicit choice', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: store.get.bind(store), setItem: store.set.bind(store) })
    saveTheme('light')
    expect(loadTheme()).toBe('light')
    saveTheme('dark')
    expect(loadTheme()).toBe('dark')
  })

  it('works with no access to storage', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(loadTheme()).toBe('dark')
    expect(() => saveTheme('light')).not.toThrow()
  })
})

describe('themedLayer', () => {
  it('keeps the light water color and the rest of its style', () => {
    const layer = themedLayer({
      id: 'water', type: 'fill', source: 'base', paint: { 'fill-color': '#ddd', 'fill-opacity': 0.5 },
    })
    expect(layer.paint).toEqual({ 'fill-color': themeValue('#ddd', '#080f1c'), 'fill-opacity': 0.5 })
  })

  it('leaves a fill with no color alone', () => {
    const fill: LayerSpecification = { id: 'pattern', type: 'fill', source: 'base' }
    expect(themedLayer(fill)).toBe(fill)
  })

  it('sets a dark halo for city names', () => {
    const city = themedLayer({
      id: 'label_city', type: 'symbol', source: 'base', paint: { 'text-color': '#000', 'text-halo-color': '#fff' },
    })
    expect(city.paint).toEqual({
      'text-color': themeValue('#000', '#f1f5fc'),
      'text-halo-width': themeValue(0, 1.5),
      'text-halo-blur': themeValue(0, 0.25),
      'text-halo-color': themeValue('#fff', '#0b1220'),
    })
  })

  it('keeps boundaries quieter than the main roads', () => {
    const line: LayerSpecification = { id: 'boundary_3', type: 'line', source: 'base', paint: { 'line-color': '#aaa' } }
    expect(themedLayer(line).paint).toEqual({ 'line-color': themeValue('#aaa', 'rgba(138, 167, 200, 0.16)') })
    expect(themedLayer({ ...line, id: 'highway_major_inner' }).paint).toEqual({ 'line-color': themeValue('#aaa', '#475468') })
  })

  it('preserves symbols that have no text color', () => {
    const shield: LayerSpecification = { id: 'shield', type: 'symbol', source: 'base' }
    expect(themedLayer(shield)).toBe(shield)
  })
})
