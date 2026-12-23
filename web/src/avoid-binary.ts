import { AVOID_TYPES, type AvoidType } from './avoid'
import { isFiniteNumber, isRecord, isUnknownArray } from './data'

export interface AvoidMeta {
  readonly count: number
  readonly distanceStep: number
  readonly tooFarCode: number
  readonly names: ReadonlyArray<string>
}

export interface AvoidSite {
  readonly name: string | null
  readonly distance: number
}

// Columns, like HexTable. A row index is the position of the cell in the
// hexagon file of the same resolution.
export interface AvoidTable {
  readonly count: number
  readonly distanceStep: number
  readonly tooFarCode: number
  readonly names: ReadonlyArray<string>
  // One block of `count` codes for each type, in AVOID_TYPES order.
  readonly codes: Uint8Array
  readonly nameIndexes: DataView
}

const BYTES_PER_NAME_INDEX = 2

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function hasSameTypeOrder(value: unknown): boolean {
  return (
    isUnknownArray(value) &&
    value.length === AVOID_TYPES.length &&
    value.every((type, index) => type === AVOID_TYPES[index])
  )
}

export function parseAvoidMeta(json: unknown): AvoidMeta {
  if (
    !isRecord(json) ||
    !isFiniteNumber(json.count) ||
    !isFiniteNumber(json.distanceStep) ||
    !isFiniteNumber(json.tooFarCode) ||
    !isUnknownArray(json.names) ||
    !json.names.every(isString)
  ) {
    throw new Error('Avoid metadata is missing a field')
  }
  // The distances are stored by position, so the app and the pipeline must agree on the order.
  if (!hasSameTypeOrder(json.types)) {
    throw new Error('Avoid metadata types do not match the app')
  }
  return {
    count: json.count,
    distanceStep: json.distanceStep,
    tooFarCode: json.tooFarCode,
    names: json.names,
  }
}

// Layout from scripts/build_avoid.py: one block of byte distances for each
// type, then one block of little-endian 16-bit name indexes for each type.
export function decodeAvoidTable(meta: AvoidMeta, bytes: Uint8Array): AvoidTable {
  const codesLength = meta.count * AVOID_TYPES.length
  const expectedLength = codesLength * (1 + BYTES_PER_NAME_INDEX)
  if (bytes.length !== expectedLength) {
    throw new Error(`Avoid data has ${bytes.length} bytes, expected ${expectedLength}`)
  }
  return {
    ...meta,
    codes: bytes.subarray(0, codesLength),
    nameIndexes: new DataView(bytes.buffer, bytes.byteOffset + codesLength),
  }
}

function position(table: AvoidTable, type: AvoidType, index: number): number {
  return AVOID_TYPES.indexOf(type) * table.count + index
}

// For a site past the limit, this is one step more than the largest distance in the UI.
export function avoidDistanceAt(table: AvoidTable, type: AvoidType, index: number): number {
  return (table.codes[position(table, type, index)] ?? table.tooFarCode) * table.distanceStep
}

export function nearestAvoidSite(table: AvoidTable, type: AvoidType, index: number): AvoidSite | null {
  const at = position(table, type, index)
  if (table.codes[at] === table.tooFarCode) return null
  const name = table.names[table.nameIndexes.getUint16(at * BYTES_PER_NAME_INDEX, true)] ?? ''
  return { name: name === '' ? null : name, distance: avoidDistanceAt(table, type, index) }
}
