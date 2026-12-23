import { AMENITIES } from './amenities'
import { isFiniteNumber, isRecord, isUnknownArray } from './data'
import { hasSameAmenityOrder, type DistanceColumns } from './hex-binary'
import type { Bounds } from './hex-viewport'

export interface AddressChunkInfo {
  readonly cell: string
  readonly count: number
  readonly bounds: Bounds
}

export interface AddressIndex {
  readonly release: string
  readonly distanceStep: number
  readonly chunks: ReadonlyArray<AddressChunkInfo>
}

export interface AddressChunk extends DistanceColumns {
  readonly cell: string
  readonly lon: Float64Array
  readonly lat: Float64Array
}

export interface AddressText {
  readonly streets: ReadonlyArray<string>
  readonly cities: ReadonlyArray<string>
  readonly number: ReadonlyArray<string>
  readonly street: ReadonlyArray<number>
  readonly city: ReadonlyArray<number>
}

const QUANT_MAX = 65535
const BYTES_PER_POSITION = 4

function parseChunkInfo(value: unknown): AddressChunkInfo {
  if (!isRecord(value) || typeof value.cell !== 'string' || !isFiniteNumber(value.count) || !isUnknownArray(value.bbox)) {
    throw new Error('Address chunk entry is missing a field')
  }
  const [west, south, east, north] = value.bbox
  if (!isFiniteNumber(west) || !isFiniteNumber(south) || !isFiniteNumber(east) || !isFiniteNumber(north)) {
    throw new Error('Address chunk box is not four numbers')
  }
  return { cell: value.cell, count: value.count, bounds: { west, south, east, north } }
}

export function parseAddressIndex(json: unknown): AddressIndex {
  if (
    !isRecord(json) ||
    typeof json.release !== 'string' ||
    !isFiniteNumber(json.distanceStep) ||
    !isUnknownArray(json.chunks)
  ) {
    throw new Error('Address index is missing a field')
  }
  if (!hasSameAmenityOrder(json.amenities)) {
    throw new Error('Address index amenities do not match the app')
  }
  return { release: json.release, distanceStep: json.distanceStep, chunks: json.chunks.map(parseChunkInfo) }
}

function dequantize(view: DataView, offset: number, count: number, low: number, high: number): Float64Array {
  const span = high - low
  return Float64Array.from({ length: count }, (_, index) => low + (view.getUint16(offset + index * 2, true) / QUANT_MAX) * span)
}

// Layout from scripts/build_addresses.py, all little-endian: a 16-bit longitude
// step across the chunk box for each address, then the latitudes, then one byte
// block for each amenity.
export function decodeAddressChunk(info: AddressChunkInfo, distanceStep: number, bytes: Uint8Array): AddressChunk {
  const { count, bounds } = info
  const expectedLength = count * (BYTES_PER_POSITION + AMENITIES.length)
  if (bytes.length !== expectedLength) {
    throw new Error(`Address chunk ${info.cell} has ${bytes.length} bytes, expected ${expectedLength}`)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    cell: info.cell,
    count,
    distanceStep,
    lon: dequantize(view, 0, count, bounds.west, bounds.east),
    lat: dequantize(view, count * 2, count, bounds.south, bounds.north),
    codes: bytes.subarray(count * BYTES_PER_POSITION),
  }
}

function isStringArray(value: unknown): value is string[] {
  return isUnknownArray(value) && value.every((item) => typeof item === 'string')
}

function isIndexArray(value: unknown, length: number): value is number[] {
  return isUnknownArray(value) && value.every((item) => Number.isInteger(item) && Number(item) >= 0 && Number(item) < length)
}

export function parseAddressText(json: unknown, count: number): AddressText {
  if (!isRecord(json) || !isStringArray(json.streets) || !isStringArray(json.cities) || !isStringArray(json.number)) {
    throw new Error('Address text is missing a field')
  }
  const { streets, cities, number } = json
  if (!isIndexArray(json.street, streets.length) || !isIndexArray(json.city, cities.length)) {
    throw new Error('Address text has a bad street or city index')
  }
  if (number.length !== count || json.street.length !== count || json.city.length !== count) {
    throw new Error(`Address text does not have ${count} addresses`)
  }
  return { streets, cities, number, street: json.street, city: json.city }
}

export function addressLabel(text: AddressText, index: number): string {
  const street = `${text.number[index] ?? ''} ${text.streets[text.street[index] ?? -1] ?? ''}`.trim()
  const city = text.cities[text.city[index] ?? -1] ?? ''
  return city === '' ? street : `${street}, ${city}`
}
