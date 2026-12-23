import { AMENITIES, isAmenity, type Amenity } from './amenities'

export interface HexRecord {
  readonly cell: string
  readonly distances: ReadonlyArray<number>
}

export interface HexFile {
  readonly release: string
  readonly distanceCap: number
  readonly hexes: ReadonlyArray<HexRecord>
}

export interface Place {
  readonly name: string
  readonly amenity: Amenity
  readonly lon: number
  readonly lat: number
}

export interface PlacesFile {
  readonly release: string
  readonly places: ReadonlyArray<Place>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Array.isArray narrows to any[], so this guard keeps the elements unknown.
function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseHexRow(row: unknown): HexRecord {
  if (!isUnknownArray(row) || row.length !== AMENITIES.length + 1) {
    throw new Error('Hex row has the wrong length')
  }
  const [cell, ...distances] = row
  if (typeof cell !== 'string' || !distances.every(isFiniteNumber)) {
    throw new Error('Hex row has the wrong types')
  }
  return { cell, distances }
}

function hasSameAmenityOrder(value: unknown): boolean {
  return (
    isUnknownArray(value) &&
    value.length === AMENITIES.length &&
    value.every((amenity, index) => amenity === AMENITIES[index])
  )
}

export function parseHexFile(json: unknown): HexFile {
  if (!isRecord(json) || typeof json.release !== 'string' || !isFiniteNumber(json.distanceCap)) {
    throw new Error('Hex file has no release or distance cap')
  }
  // The distances are stored by position, so the app and the pipeline must agree on the order.
  if (!hasSameAmenityOrder(json.amenities)) {
    throw new Error('Hex file amenities do not match the app')
  }
  if (!isUnknownArray(json.hexes)) {
    throw new Error('Hex file has no hexes')
  }
  return { release: json.release, distanceCap: json.distanceCap, hexes: json.hexes.map(parseHexRow) }
}

function parsePlaceRow(row: unknown): Place {
  if (!isUnknownArray(row) || row.length !== 4) {
    throw new Error('Place row has the wrong length')
  }
  const [name, amenity, lon, lat] = row
  if (typeof name !== 'string' || !isAmenity(amenity) || !isFiniteNumber(lon) || !isFiniteNumber(lat)) {
    throw new Error('Place row has the wrong types')
  }
  return { name, amenity, lon, lat }
}

export function parsePlacesFile(json: unknown): PlacesFile {
  if (!isRecord(json) || typeof json.release !== 'string' || !isUnknownArray(json.places)) {
    throw new Error('Places file has no release or places')
  }
  return { release: json.release, places: json.places.map(parsePlaceRow) }
}

export async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Could not load ${url} (HTTP ${response.status})`)
  }
  const json: unknown = await response.json()
  return json
}
