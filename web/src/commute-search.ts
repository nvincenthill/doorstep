import { TOO_LONG_MINUTES, type CommuteLeg, type CommuteMode } from './commute'
import type { CommuteGraph, Groups, HomeTable } from './commute-binary'
import { distanceMeters } from './geo'
import type { LonLat } from './hex-detail'

const SPEED_CLASS_MASK = 0b1111
const WALKABLE_FLAG = 0b10000
const ONE_WAY_FLAG = 0b100000
const QUANT_MAX = 65535
const NO_NODE = -1

// Nodes 0 to nodeCount - 1 are street junctions. The line stops come after them.
export interface CommuteSearch {
  readonly mode: CommuteMode
  readonly workNode: number
  // The time from each node to work.
  readonly minutes: Float32Array
  // The next node on the way to work, or -1.
  readonly next: Int32Array
}

interface NodeQueue {
  add(node: number, minutes: number): void
  // The node with the shortest time, or -1 when the queue is empty.
  takeFirst(): number
  firstMinutes(): number
}

// A binary heap in typed arrays. The search handles about a million entries, so
// an object for each entry would be slow.
export function createNodeQueue(capacity: number): NodeQueue {
  const keys = new Float32Array(capacity)
  const nodes = new Int32Array(capacity)
  let size = 0
  const keyAt = (position: number): number => (position < size ? (keys[position] ?? Infinity) : Infinity)
  const move = (from: number, to: number): void => {
    keys[to] = keys[from] ?? 0
    nodes[to] = nodes[from] ?? 0
  }
  const put = (position: number, node: number, key: number): void => {
    keys[position] = key
    nodes[position] = node
  }
  return {
    firstMinutes: () => keyAt(0),
    add: (node, minutes) => {
      let position = size
      size += 1
      while (position > 0) {
        const parent = (position - 1) >> 1
        if (keyAt(parent) <= minutes) break
        move(parent, position)
        position = parent
      }
      put(position, node, minutes)
    },
    takeFirst: () => {
      if (size === 0) return NO_NODE
      const first = nodes[0] ?? NO_NODE
      size -= 1
      const key = keys[size] ?? 0
      const node = nodes[size] ?? 0
      let position = 0
      while (position * 2 + 1 < size) {
        const left = position * 2 + 1
        const child = keyAt(left + 1) < keyAt(left) ? left + 1 : left
        if (keyAt(child) >= key) break
        move(child, position)
        position = child
      }
      put(position, node, key)
      return first
    },
  }
}

function eachItem(groups: Groups, key: number, visit: (item: number) => void): void {
  const end = groups.offsets[key + 1] ?? 0
  for (let position = groups.offsets[key] ?? 0; position < end; position += 1) {
    visit(groups.items[position] ?? 0)
  }
}

// For each speed class, the minutes for one meter.
function driveMinutesPerMeter(graph: CommuteGraph): ReadonlyArray<number> {
  return graph.meta.speedsKmh.map((speed) => 60 / (speed * 1000))
}

// The search starts at work and goes backward, so one search gives the time
// from every home. A one-way street must thus be used from its end to its start.
export function searchFromWork(
  graph: CommuteGraph,
  mode: CommuteMode,
  workNode: number,
  limit: number,
): CommuteSearch {
  const { meta, streets, transit } = graph
  const nodeTotal = meta.nodeCount + meta.stopCount
  const minutes = new Float32Array(nodeTotal).fill(Infinity)
  const next = new Int32Array(nodeTotal).fill(NO_NODE)
  // Each connection adds at most one entry, because each node is done one time.
  const queue = createNodeQueue(1 + meta.edgeCount * 2 + meta.stopCount * 2 + meta.rideCount)
  const walkRate = 1 / meta.walkMetersPerMinute
  const driveRates = driveMinutesPerMeter(graph)
  const done = new Uint8Array(nodeTotal)

  const reach = (from: number, to: number, total: number): void => {
    if (total > limit || total >= (minutes[from] ?? 0)) return
    minutes[from] = total
    next[from] = to
    queue.add(from, total)
  }
  const reachByStreet = (edge: number, from: number, to: number, againstTraffic: boolean): void => {
    const flags = streets.flags[edge] ?? 0
    const meters = streets.meters[edge] ?? 0
    const base = minutes[to] ?? 0
    if (mode === 'drive') {
      if (againstTraffic && (flags & ONE_WAY_FLAG) !== 0) return
      reach(from, to, base + meters * (driveRates[flags & SPEED_CLASS_MASK] ?? Infinity))
      return
    }
    if ((flags & WALKABLE_FLAG) !== 0) reach(from, to, base + meters * walkRate)
  }
  const visitStreetNode = (node: number): void => {
    eachItem(streets.byEnd, node, (edge) => reachByStreet(edge, streets.start[edge] ?? 0, node, false))
    eachItem(streets.byStart, node, (edge) => reachByStreet(edge, streets.end[edge] ?? 0, node, true))
    if (mode !== 'transit') return
    eachItem(transit.stopsByNode, node, (stop) => {
      reach(meta.nodeCount + stop, node, (minutes[node] ?? 0) + (transit.stopMeters[stop] ?? 0) * walkRate)
    })
  }
  const visitLineStop = (node: number): void => {
    const stop = node - meta.nodeCount
    const base = minutes[node] ?? 0
    const boardMinutes = (transit.stopMeters[stop] ?? 0) * walkRate + (transit.waitSeconds[stop] ?? 0) / 60
    reach(transit.stopNode[stop] ?? 0, node, base + boardMinutes)
    eachItem(transit.ridesByEnd, stop, (ride) => {
      reach(meta.nodeCount + (transit.rideStart[ride] ?? 0), node, base + (transit.rideSeconds[ride] ?? 0) / 60)
    })
  }

  minutes[workNode] = 0
  queue.add(workNode, 0)
  while (queue.firstMinutes() < Infinity) {
    const node = queue.takeFirst()
    if (done[node] === 1) continue
    done[node] = 1
    if (node < meta.nodeCount) visitStreetNode(node)
    else visitLineStop(node)
  }
  return { mode, workNode, minutes, next }
}

function hopLegs(graph: CommuteGraph, search: CommuteSearch, from: number, to: number): ReadonlyArray<CommuteLeg> {
  const { meta, transit } = graph
  const minutes = (search.minutes[from] ?? 0) - (search.minutes[to] ?? 0)
  const isStop = (node: number): boolean => node >= meta.nodeCount
  if (!isStop(to)) return [{ kind: search.mode === 'drive' ? 'drive' : 'walk', minutes, line: null }]
  const stop = to - meta.nodeCount
  const line = meta.lines[transit.line[stop] ?? 0] ?? null
  if (isStop(from)) return [{ kind: 'ride', minutes, line }]
  const wait = Math.min(minutes, (transit.waitSeconds[stop] ?? 0) / 60)
  return [
    { kind: 'walk', minutes: minutes - wait, line: null },
    { kind: 'wait', minutes: wait, line },
  ]
}

function pathToWork(search: CommuteSearch, homeNode: number): ReadonlyArray<number> {
  const path: number[] = []
  for (let node = homeNode; node !== NO_NODE; node = search.next[node] ?? NO_NODE) path[path.length] = node
  return path
}

function joinLegs(legs: ReadonlyArray<CommuteLeg>): ReadonlyArray<CommuteLeg> {
  const joined: CommuteLeg[] = []
  legs.forEach((leg) => {
    const last = joined[joined.length - 1]
    const same = last !== undefined && last.kind === leg.kind && last.line === leg.line
    // Replace the last leg in place: a copy for each junction of a long drive is slow.
    if (same) joined[joined.length - 1] = { ...last, minutes: last.minutes + leg.minutes }
    else joined[joined.length] = leg
  })
  return joined
}

// The legs from a home to work in travel order, or null when there is no route
// inside the limit of the search.
export function legsToWork(
  graph: CommuteGraph,
  search: CommuteSearch,
  homeNode: number,
  homeMeters = 0,
): ReadonlyArray<CommuteLeg> | null {
  if (!Number.isFinite(search.minutes[homeNode] ?? Infinity)) return null
  const path = pathToWork(search, homeNode)
  const first: CommuteLeg = {
    kind: search.mode === 'drive' ? 'drive' : 'walk',
    minutes: homeMinutes(graph, search.mode, homeMeters),
    line: null,
  }
  const hops = path.slice(1).flatMap((node, index) => hopLegs(graph, search, path[index] ?? 0, node))
  return joinLegs([first, ...hops])
}

// The way from the center of a hexagon to its street node. A car uses the
// slowest road speed there.
function homeMinutes(graph: CommuteGraph, mode: CommuteMode, meters: number): number {
  if (mode === 'drive') return meters * Math.max(...driveMinutesPerMeter(graph))
  return meters / graph.meta.walkMetersPerMinute
}

// Whole minutes, rounded up, so a commute that is a little too long does not pass.
export function gridMinutes(graph: CommuteGraph, search: CommuteSearch, homes: HomeTable): Uint8Array {
  const minutesPerMeter = homeMinutes(graph, search.mode, 1)
  return Uint8Array.from(homes.node, (node, index) => {
    const total = (search.minutes[node] ?? Infinity) + (homes.meters[index] ?? 0) * minutesPerMeter
    return Math.min(TOO_LONG_MINUTES, Math.ceil(total))
  })
}

// Whole minutes that add up to the total: round down, then give the rest to
// the legs that lost the most.
export function roundLegs(legs: ReadonlyArray<CommuteLeg>, total: number): ReadonlyArray<CommuteLeg> {
  const lost = (leg: CommuteLeg): number => leg.minutes - Math.floor(leg.minutes)
  const missing = total - legs.reduce((sum, leg) => sum + Math.floor(leg.minutes), 0)
  const order = legs.map((_, index) => index)
  const ranked = [...order].sort((a, b) => lost(legs[b] ?? NO_LEG) - lost(legs[a] ?? NO_LEG) || a - b)
  const extra = new Set(ranked.slice(0, Math.max(0, missing)))
  return legs
    .map((leg, index) => ({ ...leg, minutes: Math.floor(leg.minutes) + (extra.has(index) ? 1 : 0) }))
    .filter((leg) => leg.minutes > 0)
}

const NO_LEG: CommuteLeg = { kind: 'walk', minutes: 0, line: null }

export function nodePosition(graph: CommuteGraph, node: number): LonLat {
  const { west, south, east, north } = graph.meta.bounds
  return {
    lon: west + ((graph.streets.lon[node] ?? 0) / QUANT_MAX) * (east - west),
    lat: south + ((graph.streets.lat[node] ?? 0) / QUANT_MAX) * (north - south),
  }
}

// The street node of the hexagon network nearest to work. These nodes are on
// both the drive and the walk network, but a node of a freeway is not.
export function nearestHomeNode(graph: CommuteGraph, homes: HomeTable, position: LonLat): number {
  let best = NO_NODE
  let bestMeters = Infinity
  homes.node.forEach((node) => {
    const { lon, lat } = nodePosition(graph, node)
    const meters = distanceMeters(position.lon, position.lat, lon, lat)
    if (meters >= bestMeters) return
    best = node
    bestMeters = meters
  })
  return best
}
