import { describe, expect, it } from 'vitest'

import type { AddressText } from './address-binary'
import { findAddressIndex, parseQuery, parseStreetIndex, suggestAddresses } from './address-search'

const streets = parseStreetIndex({
  cities: ['', 'Oakland', 'San Francisco'],
  streets: [
    ['21st St', 2, [4]],
    ['21st Ave', 1, [7]],
    ['Market St', 2, [4, 5]],
    ['Market Place Dr', 1, [7]],
    ['Ridge Rd', 0, [9]],
  ],
})

describe('parseQuery', () => {
  it('takes a leading number and maps long forms to the short ones', () => {
    expect(parseQuery('3246 21st Street, San Francisco')).toEqual({
      number: '3246',
      words: ['21st', 'st', 'san', 'francisco'],
    })
  })

  it('reads an ordinal as part of the street, not as a house number', () => {
    expect(parseQuery('21st st')).toEqual({ number: null, words: ['21st', 'st'] })
    expect(parseQuery('12a 1st ave')).toEqual({ number: '12A', words: ['1st', 'ave'] })
  })

  it('has no number when the query starts with a word', () => {
    expect(parseQuery('Market')).toEqual({ number: null, words: ['market'] })
  })

  it('handles an empty query', () => {
    expect(parseQuery('  ')).toEqual({ number: null, words: [] })
  })
})

describe('suggestAddresses', () => {
  it('matches the start of each word in the street and the city', () => {
    const labels = suggestAddresses(streets, '3246 21st st san fran', 5).map((suggestion) => suggestion.label)
    expect(labels).toEqual(['3246 21st St, San Francisco'])
  })

  it('puts the shorter street name first', () => {
    const labels = suggestAddresses(streets, 'market', 5).map((suggestion) => suggestion.label)
    expect(labels).toEqual(['Market St, San Francisco', 'Market Place Dr, Oakland'])
  })

  it('finds a street with a county short form', () => {
    const county = parseStreetIndex({ cities: ['Oakland'], streets: [['College Av', 0, [1]], ['Telegraph Av', 0, [1]]] })
    const labels = (text: string) => suggestAddresses(county, text, 5).map((suggestion) => suggestion.label)
    expect(labels('5900 College Ave, Oakland')).toEqual(['5900 College Av, Oakland'])
    expect(labels('College Av')).toEqual(['College Av, Oakland'])
    expect(labels('te')).toEqual(['Telegraph Av, Oakland'])
  })

  it('leaves out an empty city', () => {
    expect(suggestAddresses(streets, 'ridge', 5)[0]?.label).toBe('Ridge Rd')
  })

  it('finds the same street when a person selects a suggestion with a county short form', () => {
    const county = parseStreetIndex({ cities: ['Fremont'], streets: [['Southerland Wy', 0, [2]], ['Park Lp', 0, [3]]] })
    for (const query of ['Southerland Way', 'Park Loop']) {
      const [choice] = suggestAddresses(county, query, 1)
      if (!choice) throw new Error('Expected a suggestion')
      expect(suggestAddresses(county, choice.label, 1)).toEqual([choice])
    }
  })

  it('prefers the chosen city when a shorter city also matches the prefixes', () => {
    const similar = parseStreetIndex({
      cities: ['San Francisco', 'South San Francisco'],
      streets: [['1st St', 0, [1]], ['1st St', 1, [2]]],
    })
    expect(suggestAddresses(similar, '1st St, South San Francisco', 1)[0]?.street.city).toBe('South San Francisco')
  })

  it('accepts punctuation, the state and a ZIP code in a pasted address', () => {
    const query = '123 Market St., San Francisco, CA 94105-1234'
    expect(suggestAddresses(streets, query, 1)[0]?.label).toBe('123 Market St, San Francisco')
    expect(suggestAddresses(streets, 'Market Street, San Francisco, California', 1)[0]?.street.name).toBe('Market St')
  })

  it('stops at the limit', () => {
    expect(suggestAddresses(streets, '21st', 1)).toHaveLength(1)
  })

  it('suggests nothing for only a number or for no match', () => {
    expect(suggestAddresses(streets, '3246', 5)).toEqual([])
    expect(suggestAddresses(streets, 'nowhere', 5)).toEqual([])
  })
})

describe('parseStreetIndex', () => {
  it('rejects a bad city index', () => {
    expect(() => parseStreetIndex({ cities: [], streets: [['A St', 3, [1]]] })).toThrow(/types/)
  })
})

describe('findAddressIndex', () => {
  const text: AddressText = {
    streets: ['21st St', 'Market St'],
    cities: ['San Francisco'],
    number: ['100', '3240', '3250', '3250'],
    street: [1, 0, 0, 1],
    city: [0, 0, 0, 0],
  }
  const street = streets.find((entry) => entry.name === '21st St')
  if (street === undefined) throw new Error('Missing fixture street')

  it('finds the exact number on the street', () => {
    expect(findAddressIndex(text, street, '3250')).toBe(2)
  })

  it('falls back to the nearest number on the street', () => {
    expect(findAddressIndex(text, street, '3243')).toBe(1)
  })

  it('takes the first address without a number', () => {
    expect(findAddressIndex(text, street, null)).toBe(1)
  })

  it('returns null when the chunk does not have the street', () => {
    const other = streets.find((entry) => entry.name === 'Ridge Rd')
    if (other === undefined) throw new Error('Missing fixture street')
    expect(findAddressIndex(text, other, '1')).toBeNull()
  })
})
