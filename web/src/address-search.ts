import type { AddressText } from './address-binary'
import { isFiniteNumber, isRecord, isUnknownArray } from './data'

export interface StreetEntry {
  readonly name: string
  readonly city: string
  readonly chunks: ReadonlyArray<number>
  // Lowercase words of the street and city, so a search does not lowercase 147k names each key press.
  readonly words: ReadonlyArray<string>
}

export interface AddressQuery {
  readonly number: string | null
  readonly words: ReadonlyArray<string>
}

export interface Suggestion {
  readonly label: string
  readonly street: StreetEntry
  readonly number: string | null
}

// People type the long form, and the data uses the short one.
const ABBREVIATIONS: Readonly<Record<string, string>> = {
  street: 'st',
  avenue: 'ave',
  boulevard: 'blvd',
  drive: 'dr',
  road: 'rd',
  lane: 'ln',
  court: 'ct',
  place: 'pl',
  terrace: 'ter',
  circle: 'cir',
  highway: 'hwy',
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
}

// Some counties use a different short form. Only the data needs these: a person
// who types "te" can want "Telegraph".
const DATA_VARIANTS: Readonly<Record<string, string>> = {
  av: 'ave',
  wy: 'way',
  ci: 'cir',
  te: 'ter',
  bl: 'blvd',
  lp: 'loop',
}

function words(text: string): ReadonlyArray<string> {
  return text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((word) => word !== '')
    .map((word) => ABBREVIATIONS[word] ?? word)
}

function parseStreetRow(row: unknown, cities: ReadonlyArray<string>): StreetEntry {
  if (!isUnknownArray(row) || row.length !== 3) throw new Error('Street row has the wrong length')
  const [name, cityIndex, chunks] = row
  const city = isFiniteNumber(cityIndex) ? cities[cityIndex] : undefined
  if (typeof name !== 'string' || city === undefined || !isUnknownArray(chunks) || !chunks.every(Number.isInteger)) {
    throw new Error('Street row has the wrong types')
  }
  return { name, city, chunks: chunks.map(Number), words: words(`${name} ${city}`).map((word) => DATA_VARIANTS[word] ?? word) }
}

export function parseStreetIndex(json: unknown): ReadonlyArray<StreetEntry> {
  if (!isRecord(json) || !isUnknownArray(json.cities) || !isUnknownArray(json.streets)) {
    throw new Error('Street index is missing a field')
  }
  const cities = json.cities.map(String)
  return json.streets.map((row) => parseStreetRow(row, cities))
}

// "3246" and "12a" are house numbers, and "21st" is the start of a street name.
const HOUSE_NUMBER = /^\d+[a-z]?$/

export function parseQuery(text: string): AddressQuery {
  const [first, ...rest] = words(text)
  if (first !== undefined && HOUSE_NUMBER.test(first)) return { number: first.toUpperCase(), words: rest }
  return { number: null, words: first === undefined ? [] : [first, ...rest] }
}

export function streetLabel(street: StreetEntry): string {
  return street.city === '' ? street.name : `${street.name}, ${street.city}`
}

function matches(street: StreetEntry, queryWords: ReadonlyArray<string>): boolean {
  return queryWords.every((word) => street.words.some((streetWord) => streetWord.startsWith(word)))
}

export function suggestAddresses(
  streets: ReadonlyArray<StreetEntry>,
  text: string,
  limit: number,
): ReadonlyArray<Suggestion> {
  const query = parseQuery(text)
  if (query.words.length === 0) return []
  const found = streets.filter((street) => matches(street, query.words))
  // A short name is usually the main street that the person means ("Market St", not "Market Place Dr").
  const ranked = [...found].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))
  return ranked.slice(0, limit).map((street) => ({
    label: query.number === null ? streetLabel(street) : `${query.number} ${streetLabel(street)}`,
    street,
    number: query.number,
  }))
}

function numericPart(number: string): number {
  return Number.parseInt(number, 10) || 0
}

// The exact number if the street has it, or else the nearest number on the street.
export function findAddressIndex(text: AddressText, street: StreetEntry, number: string | null): number | null {
  const onStreet = text.number
    .map((_, index) => index)
    .filter((index) => text.streets[text.street[index] ?? -1] === street.name && text.cities[text.city[index] ?? -1] === street.city)
  if (onStreet.length === 0) return null
  if (number === null) return onStreet[0] ?? null
  const exact = onStreet.find((index) => text.number[index]?.toUpperCase() === number)
  if (exact !== undefined) return exact
  const target = numericPart(number)
  const distance = (index: number): number => Math.abs(numericPart(text.number[index] ?? '') - target)
  return onStreet.reduce((best, index) => (distance(index) < distance(best) ? index : best))
}
