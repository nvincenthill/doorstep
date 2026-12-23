import { isFiniteNumber, isRecord, isUnknownArray } from './data'
import type { Bounds } from './hex-viewport'

export interface CommuteMeta {
  readonly bounds: Bounds
  readonly walkMetersPerMinute: number
  readonly speedsKmh: ReadonlyArray<number>
  readonly nodeCount: number
  readonly edgeCount: number
  readonly stopCount: number
  readonly rideCount: number
  readonly detailCount: number
  readonly overviewCount: number
  readonly lines: ReadonlyArray<string>
}

// The items of each key, in one flat list: the items of key k are at
// positions offsets[k] to offsets[k + 1].
export interface Groups {
  readonly offsets: Uint32Array
  readonly items: Uint32Array
}

export interface StreetTable {
  readonly lon: Uint16Array
  readonly lat: Uint16Array
  readonly start: Uint32Array
  readonly end: Uint32Array
  readonly meters: Uint16Array
  readonly flags: Uint8Array
  readonly byStart: Groups
  readonly byEnd: Groups
}

// A line stop is one stop of one line in one direction.
export interface TransitTable {
  readonly stopNode: Uint32Array
  readonly stopMeters: Uint16Array
  readonly waitSeconds: Uint16Array
  readonly line: Uint16Array
  readonly rideStart: Uint32Array
  readonly rideSeconds: Uint16Array
  readonly stopsByNode: Groups
  readonly ridesByEnd: Groups
}

export interface CommuteGraph {
  readonly meta: CommuteMeta
  readonly streets: StreetTable
  readonly transit: TransitTable
}

// The street node nearest to each hexagon, in the cell order of the grid.
export interface HomeTable {
  readonly node: Uint32Array
  readonly meters: Uint16Array
}

function numberField(json: Record<string, unknown>, field: keyof CommuteMeta): number {
  const value = json[field]
  if (!isFiniteNumber(value) || value < 0) throw new Error(`Commute data has a wrong ${field}`)
  return value
}

function parseBounds(value: unknown): Bounds {
  if (!isUnknownArray(value) || value.length !== 4) throw new Error('Commute data has wrong bounds')
  const [west, south, east, north] = value
  if (!isFiniteNumber(west) || !isFiniteNumber(south) || !isFiniteNumber(east) || !isFiniteNumber(north)) {
    throw new Error('Commute data has wrong bounds')
  }
  return { west, south, east, north }
}

export function parseCommuteMeta(json: unknown): CommuteMeta {
  if (!isRecord(json) || !isUnknownArray(json.speedsKmh) || !isUnknownArray(json.lines)) {
    throw new Error('Commute data is missing a field')
  }
  if (!json.speedsKmh.every((speed) => isFiniteNumber(speed) && speed > 0)) {
    throw new Error('Commute data has a wrong speed')
  }
  return {
    bounds: parseBounds(json.bounds),
    walkMetersPerMinute: numberField(json, 'walkMetersPerMinute'),
    speedsKmh: json.speedsKmh.map(Number),
    nodeCount: numberField(json, 'nodeCount'),
    edgeCount: numberField(json, 'edgeCount'),
    stopCount: numberField(json, 'stopCount'),
    rideCount: numberField(json, 'rideCount'),
    detailCount: numberField(json, 'detailCount'),
    overviewCount: numberField(json, 'overviewCount'),
    lines: json.lines.map(String),
  }
}

function requireSize(name: string, bytes: Uint8Array, expected: number): void {
  if (bytes.byteLength !== expected) {
    throw new Error(`${name} has ${bytes.byteLength} bytes, but ${expected} are necessary`)
  }
}

// The columns are not aligned in the file, so copy each one before the view.
function column(bytes: Uint8Array, offset: number, length: number): ArrayBuffer {
  return new Uint8Array(bytes.subarray(offset, offset + length)).buffer
}

export function groupByKey(keys: Uint32Array, keyCount: number): Groups {
  const offsets = new Uint32Array(keyCount + 1)
  keys.forEach((key) => {
    offsets[key + 1] = (offsets[key + 1] ?? 0) + 1
  })
  offsets.forEach((count, index) => {
    offsets[index] = count + (offsets[index - 1] ?? 0)
  })
  const nextFree = offsets.slice()
  const items = new Uint32Array(keys.length)
  keys.forEach((key, item) => {
    const position = nextFree[key] ?? 0
    items[position] = item
    nextFree[key] = position + 1
  })
  return { offsets, items }
}

function repeatIndexes(counts: Uint8Array, total: number): Uint32Array {
  const repeated = new Uint32Array(total)
  counts.reduce((position, count, index) => {
    repeated.fill(index, position, position + count)
    return position + count
  }, 0)
  return repeated
}

export function decodeStreets(meta: CommuteMeta, bytes: Uint8Array): StreetTable {
  const { nodeCount, edgeCount } = meta
  requireSize('commute-streets', bytes, nodeCount * 5 + edgeCount * 7)
  const edgeOffset = nodeCount * 5
  const counts = bytes.subarray(nodeCount * 4, edgeOffset)
  const start = repeatIndexes(counts, edgeCount)
  const delta = new Int32Array(column(bytes, edgeOffset, edgeCount * 4))
  const end = start.map((node, edge) => node + (delta[edge] ?? 0))
  return {
    lon: new Uint16Array(column(bytes, 0, nodeCount * 2)),
    lat: new Uint16Array(column(bytes, nodeCount * 2, nodeCount * 2)),
    start,
    end,
    meters: new Uint16Array(column(bytes, edgeOffset + edgeCount * 4, edgeCount * 2)),
    flags: bytes.slice(edgeOffset + edgeCount * 6),
    byStart: groupByKey(start, nodeCount),
    byEnd: groupByKey(end, nodeCount),
  }
}

export function decodeTransit(meta: CommuteMeta, bytes: Uint8Array): TransitTable {
  const { stopCount, rideCount, nodeCount } = meta
  requireSize('commute-transit', bytes, stopCount * 10 + rideCount * 10)
  const rideOffset = stopCount * 10
  const stopNode = new Uint32Array(column(bytes, 0, stopCount * 4))
  const rideEnd = new Uint32Array(column(bytes, rideOffset + rideCount * 4, rideCount * 4))
  return {
    stopNode,
    stopMeters: new Uint16Array(column(bytes, stopCount * 4, stopCount * 2)),
    waitSeconds: new Uint16Array(column(bytes, stopCount * 6, stopCount * 2)),
    line: new Uint16Array(column(bytes, stopCount * 8, stopCount * 2)),
    rideStart: new Uint32Array(column(bytes, rideOffset, rideCount * 4)),
    rideSeconds: new Uint16Array(column(bytes, rideOffset + rideCount * 8, rideCount * 2)),
    stopsByNode: groupByKey(stopNode, nodeCount),
    ridesByEnd: groupByKey(rideEnd, stopCount),
  }
}

export function decodeHomes(bytes: Uint8Array, count: number): HomeTable {
  requireSize('commute-hexes', bytes, count * 6)
  return {
    node: new Uint32Array(column(bytes, 0, count * 4)),
    meters: new Uint16Array(column(bytes, count * 4, count * 2)),
  }
}
