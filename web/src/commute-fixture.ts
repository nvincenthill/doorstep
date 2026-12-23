import { groupByKey, type CommuteGraph } from './commute-binary'

interface FixtureEdge {
  readonly start: number
  readonly end: number
  readonly meters: number
  readonly walkable?: boolean
  readonly oneWay?: boolean
}

interface FixtureStop {
  readonly node: number
  readonly line: number
  readonly waitMinutes: number
}

interface FixtureRide {
  readonly start: number
  readonly end: number
  readonly minutes: number
}

export interface FixtureGraph {
  readonly nodeCount: number
  readonly edges: ReadonlyArray<FixtureEdge>
  readonly stops?: ReadonlyArray<FixtureStop>
  readonly rides?: ReadonlyArray<FixtureRide>
}

// Walk 100 m in 1 min and drive 1000 m in 1 min, so the tests have round numbers.
export function makeCommuteGraph({ nodeCount, edges, stops = [], rides = [] }: FixtureGraph): CommuteGraph {
  const start = Uint32Array.from(edges, (edge) => edge.start)
  const end = Uint32Array.from(edges, (edge) => edge.end)
  const stopNode = Uint32Array.from(stops, (stop) => stop.node)
  const nodeSteps = Uint16Array.from({ length: nodeCount }, (_, node) => node * 1000)
  return {
    meta: {
      bounds: { west: -123, south: 37, east: -122, north: 38 },
      walkMetersPerMinute: 100,
      speedsKmh: [60],
      nodeCount,
      edgeCount: edges.length,
      stopCount: stops.length,
      rideCount: rides.length,
      detailCount: 0,
      overviewCount: 0,
      lines: ['BART Yellow', 'AC Transit 51B'],
    },
    streets: {
      lon: nodeSteps,
      lat: nodeSteps,
      start,
      end,
      meters: Uint16Array.from(edges, (edge) => edge.meters),
      flags: Uint8Array.from(edges, (edge) => (edge.walkable === false ? 0 : 16) + (edge.oneWay === true ? 32 : 0)),
      byStart: groupByKey(start, nodeCount),
      byEnd: groupByKey(end, nodeCount),
    },
    transit: {
      stopNode,
      stopMeters: new Uint16Array(stops.length),
      waitSeconds: Uint16Array.from(stops, (stop) => stop.waitMinutes * 60),
      line: Uint16Array.from(stops, (stop) => stop.line),
      rideStart: Uint32Array.from(rides, (ride) => ride.start),
      rideSeconds: Uint16Array.from(rides, (ride) => ride.minutes * 60),
      stopsByNode: groupByKey(stopNode, nodeCount),
      ridesByEnd: groupByKey(
        Uint32Array.from(rides, (ride) => ride.end),
        stops.length,
      ),
    },
  }
}
