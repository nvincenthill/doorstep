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
const ABBREVIATIONS = new Map(Object.entries({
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
}))

// A county short form can also be a prefix. "Te" can mean "Terrace" or the start of "Telegraph".
const DATA_VARIANTS = new Map(Object.entries({
  av: 'ave',
  wy: 'way',
  ci: 'cir',
  te: 'ter',
  bl: 'blvd',
  lp: 'loop',
}))

function words(text: string): ReadonlyArray<string> {
  return text
    .toLowerCase()
    .replaceAll('.', '')
    .split(/[\s,]+/)
    .filter((word) => word !== '')
    .map((word) => ABBREVIATIONS.get(word) ?? word)
}

function parseStreetRow(row: unknown, cities: ReadonlyArray<string>): StreetEntry {
  if (!isUnknownArray(row) || row.length !== 3) throw new Error('Street row has the wrong length')
  const [name, cityIndex, chunks] = row
  const city = isFiniteNumber(cityIndex) ? cities[cityIndex] : undefined
  if (typeof name !== 'string' || city === undefined || !isUnknownArray(chunks) || !chunks.every(Number.isInteger)) {
    throw new Error('Street row has the wrong types')
  }
  return { name, city, chunks: chunks.map(Number), words: words(`${name} ${city}`).map((word) => DATA_VARIANTS.get(word) ?? word) }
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
  // A pasted address can include a state and ZIP code. The index ends at the city.
  const local = text.trim().replace(/[,\s]+9\d{4}(?:-\d{4})?$/, '').replace(/,\s*ca(?:lifornia)?$|\s+ca$/i, '')
  const [first, ...rest] = words(local)
  if (first !== undefined && HOUSE_NUMBER.test(first)) return { number: first.toUpperCase(), words: rest }
  return { number: null, words: first === undefined ? [] : [first, ...rest] }
}

export function streetLabel(street: StreetEntry): string {
  return street.city === '' ? street.name : `${street.name}, ${street.city}`
}

export function suggestAddresses(
  streets: ReadonlyArray<StreetEntry>,
  text: string,
  limit: number,
): ReadonlyArray<Suggestion> {
  const query = parseQuery(text)
  if (query.words.length === 0) return []
  const expanded = query.words.map((word) => DATA_VARIANTS.get(word) ?? word)
  const found = streets.filter((street) =>
    query.words.every((word, index) => street.words.some((part) => part.startsWith(word) || part === expanded[index])),
  )
  // "South San Francisco" can also match "San Francisco" by prefix. Honor the full label first.
  const exact = found.find(
    (street) => street.words.length === expanded.length && expanded.every((word, index) => street.words[index] === word),
  )
  // A short name is usually the main street that the person means ("Market St", not "Market Place Dr").
  const ranked = [...found].sort((a, b) =>
    Number(b === exact) - Number(a === exact) || a.name.length - b.name.length || a.name.localeCompare(b.name),
  )
  return ranked.slice(0, limit).map((street) => ({
    label: query.number === null ? streetLabel(street) : `${query.number} ${streetLabel(street)}`,
    street,
    number: query.number,
  }))
}

function numericPart(number: string): number {
  return Number.parseInt(number, 10) || 0
}

// Compare numbers the same way within a file and across all files for a street.
export function closestHouse<T>(candidates: ReadonlyArray<T>, number: string | null, house: (item: T) => string): T | null {
  const first = candidates[0]
  if (first === undefined || number === null) return first ?? null
  const exact = candidates.find((item) => house(item).toUpperCase() === number)
  if (exact !== undefined) return exact
  const target = numericPart(number)
  const distance = (item: T): number => Math.abs(numericPart(house(item)) - target)
  return candidates.reduce((best, item) => (distance(item) < distance(best) ? item : best))
}

// The exact number if the street has it, or else the nearest number on the street.
export function findAddressIndex(text: AddressText, street: StreetEntry, number: string | null): number | null {
  const onStreet = text.number
    .map((_, index) => index)
    .filter((index) => text.streets[text.street[index] ?? -1] === street.name && text.cities[text.city[index] ?? -1] === street.city)
  return closestHouse(onStreet, number, (index) => text.number[index] ?? '')
}
