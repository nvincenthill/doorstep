import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadTheme, saveTheme, themeColor, themedLayer } from './theme'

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
    expect(layer.paint).toEqual({ 'fill-color': themeColor('#ddd', '#101a29'), 'fill-opacity': 0.5 })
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
      'text-color': themeColor('#000', '#f1f5fc'),
      'text-halo-color': themeColor('#fff', '#101926'),
    })
  })

  it('preserves symbols that have no text color', () => {
    const shield: LayerSpecification = { id: 'shield', type: 'symbol', source: 'base' }
    expect(themedLayer(shield)).toBe(shield)
  })
})
