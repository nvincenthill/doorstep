import { describe, expect, it } from 'vitest'

import { selectionFromHash, selectionToHash, type UrlSelection } from './url-state'

const limits = { radius: { min: 200, max: 1500, step: 50 }, avoidRadius: { min: 200, max: 5000, step: 100 } }
const fallback: UrlSelection = {
  amenities: ['grocery', 'park', 'gym', 'coffee'],
  radius: 500,
  radiusOverrides: {},
  avoid: [],
  avoidRadius: 1000,
}

describe('selectionToHash', () => {
  it('writes the amenities, own limits and avoid types', () => {
    const selection = { ...fallback, amenities: ['grocery', 'coffee'] as const, radiusOverrides: { coffee: 300 }, avoid: ['freeway'] as const }
    expect(selectionToHash(selection)).toBe('a=grocery,coffee:300&r=500&x=freeway&xr=1000')
  })

  it('leaves out the avoid part with no avoid types', () => {
    expect(selectionToHash(fallback)).toBe('a=grocery,park,gym,coffee&r=500')
  })

  it('writes an empty amenity list', () => {
    expect(selectionToHash({ ...fallback, amenities: [] })).toBe('a=&r=500')
  })
})

describe('selectionFromHash', () => {
  it('reads back what it wrote', () => {
    const selection: UrlSelection = {
      amenities: ['grocery', 'dog_park', 'bar'],
      radius: 800,
      radiusOverrides: { bar: 300 },
      avoid: ['airport', 'freeway'],
      avoidRadius: 2500,
    }
    expect(selectionFromHash(`#${selectionToHash(selection)}`, fallback, limits)).toEqual(selection)
  })

  it('uses the defaults for an empty hash', () => {
    expect(selectionFromHash('', fallback, limits)).toEqual(fallback)
  })

  it('keeps an empty amenity list', () => {
    expect(selectionFromHash('#a=&r=500', fallback, limits).amenities).toEqual([])
  })

  it('keeps valid filters when a link contains a bad percent escape', () => {
    const link = '#a=gym%2Ccoffee%3A300&r=%E0%A4%A&x=airport&xr=900'
    expect(selectionFromHash(link, fallback, limits)).toEqual({
      ...fallback, amenities: ['gym', 'coffee'], radiusOverrides: { coffee: 300 }, avoid: ['airport'], avoidRadius: 900,
    })
    expect(selectionFromHash('#a=%ZZ&r=700', fallback, limits)).toEqual({ ...fallback, radius: 700 })
  })

  it('rejects distances between slider steps for all three kinds of limit', () => {
    const link = '#a=park:721,coffee:300&r=575&x=airport&xr=550'
    expect(selectionFromHash(link, fallback, limits)).toEqual({
      ...fallback, amenities: ['park', 'coffee'], radiusOverrides: { coffee: 300 }, avoid: ['airport'],
    })
  })

  it('drops unknown names and values out of range', () => {
    const selection = selectionFromHash('#a=gym:99999,unicorn,park:x&r=5&x=volcano,airport&xr=-1', fallback, limits)
    expect(selection).toEqual({ ...fallback, amenities: ['park', 'gym'], avoid: ['airport'] })
  })

  it('keeps the data order and no duplicates', () => {
    expect(selectionFromHash('#a=park,grocery,park', fallback, limits).amenities).toEqual(['grocery', 'park'])
  })

  it('accepts a limit at each end of the range', () => {
    expect(selectionFromHash('#a=gym:200,park:1500&r=500', fallback, limits).radiusOverrides).toEqual({ gym: 200, park: 1500 })
  })

  it('stores no own limit that equals the default', () => {
    expect(selectionFromHash('#a=gym:500&r=500', fallback, limits).radiusOverrides).toEqual({})
  })

  it('lets a place to avoid win over its paired amenity', () => {
    const selection = selectionFromHash('#a=bar,high_school,gym&x=nightlife', fallback, limits)
    expect(selection.amenities).toEqual(['high_school', 'gym'])
    expect(selection.avoid).toEqual(['nightlife'])
  })
})
