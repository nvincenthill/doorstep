import { isAmenity, type Amenity } from './amenities'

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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Array.isArray narrows to any[], so this guard keeps the elements unknown.
export function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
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

export async function fetchBytes(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Could not load ${url} (HTTP ${response.status})`)
  }
  return new Uint8Array(await response.arrayBuffer())
}
