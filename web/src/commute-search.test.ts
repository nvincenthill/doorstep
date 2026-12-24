import { describe, expect, it } from 'vitest'

import { TOO_LONG_MINUTES, type CommuteLeg } from './commute'
import { makeCommuteGraph, type FixtureGraph } from './commute-fixture'
import {
  createNodeQueue,
  gridMinutes,
  isRailLine,
  legsToWork,
  nearestHomeNode,
  nodePosition,
  roundLegs,
  searchFromWork,
  searchParkAndRide,
} from './commute-search'

const LIMIT = 90

function shortLegs(legs: ReadonlyArray<CommuteLeg> | null): ReadonlyArray<string> | null {
  return legs && legs.map((leg) => `${leg.kind} ${Math.round(leg.minutes)}${leg.line === null ? '' : ` ${leg.line}`}`)
}

describe('createNodeQueue', () => {
  it('gives the nodes in the order of their time', () => {
    const queue = createNodeQueue(6)
    const times = [5, 1, 4, 1, 3, 2]
    times.forEach((time, node) => queue.add(node, time))
    const taken = times.map(() => times[queue.takeFirst()])
    expect(taken).toEqual([1, 1, 2, 3, 4, 5])
    expect(queue.takeFirst()).toBe(-1)
    expect(queue.firstMinutes()).toBe(Infinity)
  })
})

describe('searchFromWork on streets', () => {
  // 0 → 1 → 2 is a one-way pair of 1 km streets. 2 - 0 is a 5 km two-way street.
  const graph = makeCommuteGraph({
    nodeCount: 4,
    edges: [
      { start: 0, end: 1, meters: 1000, oneWay: true },
      { start: 1, end: 2, meters: 1000, oneWay: true },
      { start: 2, end: 0, meters: 5000 },
    ],
  })

  it('drives from home to work in the direction of a one-way street', () => {
    const { minutes } = searchFromWork(graph, 'drive', 2, LIMIT)
    expect(Array.from(minutes)).toEqual([2, 1, 0, Infinity])
  })

  it('takes the long way when the one-way street goes the other way', () => {
    const { minutes } = searchFromWork(graph, 'drive', 0, LIMIT)
    expect(Array.from(minutes)).toEqual([0, 6, 5, Infinity])
  })

  it('walks against the traffic of a one-way street', () => {
    const { minutes } = searchFromWork(graph, 'walk', 0, LIMIT)
    expect(Array.from(minutes)).toEqual([0, 10, 20, Infinity])
  })

  it('does not walk on a freeway', () => {
    const freeway = makeCommuteGraph({ nodeCount: 2, edges: [{ start: 0, end: 1, meters: 1000, walkable: false }] })
    expect(searchFromWork(freeway, 'walk', 1, LIMIT).minutes[0]).toBe(Infinity)
    expect(searchFromWork(freeway, 'drive', 1, LIMIT).minutes[0]).toBe(1)
  })

  it('keeps a time that is equal to the limit and drops a longer one', () => {
    const { minutes } = searchFromWork(graph, 'walk', 0, 10)
    expect(Array.from(minutes)).toEqual([0, 10, Infinity, Infinity])
  })

  it('has no legs when there is no route', () => {
    expect(legsToWork(graph, searchFromWork(graph, 'drive', 2, LIMIT), 3)).toBeNull()
  })

  it('joins the streets of a drive into one leg', () => {
    const search = searchFromWork(graph, 'drive', 2, LIMIT)
    expect(shortLegs(legsToWork(graph, search, 0))).toEqual(['drive 2'])
  })
})

describe('searchFromWork on transit', () => {
  // Home 0, a 500 m walk to station 1, a train to 2 and 3, a bus from 3 to 4, a 200 m walk to work 5.
  const graph = makeCommuteGraph({
    nodeCount: 6,
    edges: [
      { start: 0, end: 1, meters: 500 },
      { start: 4, end: 5, meters: 200 },
    ],
    stops: [
      { node: 1, line: 0, waitMinutes: 5 },
      { node: 2, line: 0, waitMinutes: 5 },
      { node: 3, line: 0, waitMinutes: 5 },
      { node: 3, line: 1, waitMinutes: 8 },
      { node: 4, line: 1, waitMinutes: 8 },
    ],
    rides: [
      { start: 0, end: 1, minutes: 10 },
      { start: 1, end: 2, minutes: 10 },
      { start: 3, end: 4, minutes: 6 },
    ],
  })
  const search = searchFromWork(graph, 'transit', 5, LIMIT)

  it('adds the walk, the waits and the rides, with one transfer', () => {
    expect(search.minutes[0]).toBe(5 + 5 + 20 + 8 + 6 + 2)
    expect(shortLegs(legsToWork(graph, search, 0))).toEqual([
      'walk 5',
      'wait 5 BART Yellow',
      'ride 20 BART Yellow',
      'walk 0',
      'wait 8 AC Transit 51B',
      'ride 6 AC Transit 51B',
      'walk 2',
    ])
  })

  it('has legs that add up to the total', () => {
    const legs = legsToWork(graph, search, 0, 100) ?? []
    expect(legs.reduce((sum, leg) => sum + leg.minutes, 0)).toBeCloseTo(47)
  })

  it('does not ride in the wrong direction', () => {
    expect(searchFromWork(graph, 'transit', 0, LIMIT).minutes[4]).toBe(Infinity)
  })

  it('does not use transit for a walk', () => {
    expect(searchFromWork(graph, 'walk', 5, LIMIT).minutes[0]).toBe(Infinity)
  })
})

describe('gridMinutes', () => {
  it('rounds up, adds the way to the street, and marks a commute that is too long', () => {
    const graph = makeCommuteGraph({ nodeCount: 3, edges: [{ start: 0, end: 1, meters: 1000 }] })
    const homes = { node: Uint32Array.of(0, 0, 1, 2), meters: Uint16Array.of(0, 10, 0, 0) }
    const minutes = gridMinutes(graph, searchFromWork(graph, 'walk', 1, LIMIT), homes)
    expect(Array.from(minutes)).toEqual([10, 11, 0, TOO_LONG_MINUTES])
  })
})

describe('roundLegs', () => {
  const leg = (minutes: number): CommuteLeg => ({ kind: 'walk', minutes, line: null })

  it('gives whole minutes that add up to the total', () => {
    expect(roundLegs([leg(4.4), leg(5.7), leg(20.3)], 31).map((item) => item.minutes)).toEqual([5, 6, 20])
  })

  it('drops a leg of zero minutes', () => {
    expect(roundLegs([leg(0), leg(3)], 3)).toEqual([leg(3)])
  })

  it('accepts no legs', () => {
    expect(roundLegs([], 0)).toEqual([])
  })
})

describe('nearestHomeNode', () => {
  const graph = makeCommuteGraph({ nodeCount: 4, edges: [] })

  it('finds the nearest node that a hexagon uses', () => {
    const homes = { node: Uint32Array.of(0, 3), meters: new Uint16Array(2) }
    expect(nearestHomeNode(graph, homes, nodePosition(graph, 2))).toBe(3)
  })

  it('finds nothing without hexagons', () => {
    const homes = { node: new Uint32Array(0), meters: new Uint16Array(0) }
    expect(nearestHomeNode(graph, homes, { lon: -122, lat: 37 })).toBe(-1)
  })
})

describe('isRailLine', () => {
  it('accepts the BART and Caltrain lines', () => {
    expect(['BART', 'BART Green', 'Caltrain', 'Caltrain Local Weekday'].every(isRailLine)).toBe(true)
  })

  it('refuses buses, light rail and names that only start with the same letters', () => {
    expect(['AC Transit 210', 'VTA Orange', 'Muni N', 'BARTlett Shuttle', ''].some(isRailLine)).toBe(false)
  })
})

describe('searchParkAndRide', () => {
  // Work is node 0, station S is node 1. A train goes from S to work in 10 min
  // with a 2 min wait. Home H is a 10 km drive from S, home F a 25 km drive.
  function stationGraph(line: number, edges: FixtureGraph['edges']): FixtureGraph {
    return {
      nodeCount: 4,
      edges,
      stops: [
        { node: 0, line, waitMinutes: 2 },
        { node: 1, line, waitMinutes: 2 },
      ],
      rides: [{ start: 1, end: 0, minutes: 10 }],
    }
  }
  const twoWay = [
    { start: 1, end: 2, meters: 10000 },
    { start: 1, end: 3, meters: 25000 },
  ]
  const parkAndRide = (fixture: FixtureGraph): ReadonlyArray<number> => {
    const graph = makeCommuteGraph(fixture)
    return Array.from(searchParkAndRide(graph, searchFromWork(graph, 'car-train', 0, LIMIT), LIMIT).minutes)
  }

  it('adds the drive, 3 min to park, the wait and the ride', () => {
    const graph = makeCommuteGraph(stationGraph(0, twoWay))
    const search = searchParkAndRide(graph, searchFromWork(graph, 'car-train', 0, LIMIT), LIMIT)
    expect(search.minutes[1]).toBe(15)
    expect(search.minutes[2]).toBe(25)
    expect(search.driveMinutes[2]).toBe(10)
    expect(search.station[2]).toBe(1)
  })

  it('drops a drive of more than 20 min', () => {
    expect(parkAndRide(stationGraph(0, twoWay))[3]).toBe(Infinity)
  })

  it('starts no drive at a bus stop', () => {
    expect(parkAndRide(stationGraph(1, twoWay)).every((minutes) => minutes === Infinity)).toBe(true)
  })

  it('drives a one-way street only in its direction', () => {
    expect(parkAndRide(stationGraph(0, [{ start: 1, end: 2, meters: 10000, oneWay: true }]))[2]).toBe(Infinity)
    expect(parkAndRide(stationGraph(0, [{ start: 2, end: 1, meters: 10000, oneWay: true }]))[2]).toBe(25)
  })

  it('gives each hexagon the shorter trip, so it is never slower than transit', () => {
    // Home 1 is at the station, so the train alone (12 min) beats parking there.
    // Home 2 also has a 2.4 km walk to work (24 min): shorter than the car trip.
    const fixture = stationGraph(0, [...twoWay, { start: 2, end: 0, meters: 2400 }])
    const graph = makeCommuteGraph(fixture)
    const transit = searchFromWork(graph, 'car-train', 0, LIMIT)
    const homes = { node: Uint32Array.of(1, 2, 3), meters: Uint16Array.of(0, 0, 1000) }
    const withCar = gridMinutes(graph, transit, homes, searchParkAndRide(graph, transit, LIMIT))
    const transitOnly = gridMinutes(graph, transit, homes)
    expect(Array.from(withCar)).toEqual([12, 24, Math.min(TOO_LONG_MINUTES, Array.from(transitOnly)[2] ?? 0)])
    expect(Array.from(withCar).every((minutes, index) => minutes <= (transitOnly[index] ?? 0))).toBe(true)
  })

  it('drives from the center of the hexagon to its node at the slowest road speed', () => {
    const graph = makeCommuteGraph(stationGraph(0, twoWay))
    const transit = searchFromWork(graph, 'car-train', 0, LIMIT)
    const homes = { node: Uint32Array.of(2), meters: Uint16Array.of(500) }
    expect(Array.from(gridMinutes(graph, transit, homes, searchParkAndRide(graph, transit, LIMIT)))).toEqual([26])
  })

  it('gives the legs of a car trip in travel order, and they add up to the total', () => {
    const graph = makeCommuteGraph(stationGraph(0, twoWay))
    const transit = searchFromWork(graph, 'car-train', 0, LIMIT)
    const legs = legsToWork(graph, transit, 2, 0, searchParkAndRide(graph, transit, LIMIT))
    expect(shortLegs(legs)).toEqual(['drive 10', 'walk 3', 'wait 2 BART Yellow', 'ride 10 BART Yellow', 'walk 0'])
    expect(shortLegs(roundLegs(legs ?? [], 25))).toEqual([
      'drive 10',
      'walk 3',
      'wait 2 BART Yellow',
      'ride 10 BART Yellow',
    ])
  })

  it('gives the transit legs when the transit trip is shorter', () => {
    const graph = makeCommuteGraph(stationGraph(0, twoWay))
    const transit = searchFromWork(graph, 'car-train', 0, LIMIT)
    const legs = legsToWork(graph, transit, 1, 0, searchParkAndRide(graph, transit, LIMIT))
    expect(shortLegs(legs)).toEqual(['walk 0', 'wait 2 BART Yellow', 'ride 10 BART Yellow', 'walk 0'])
  })

  it('gives no legs when neither trip reaches work', () => {
    const graph = makeCommuteGraph(stationGraph(0, twoWay))
    const transit = searchFromWork(graph, 'car-train', 0, LIMIT)
    expect(legsToWork(graph, transit, 3, 0, searchParkAndRide(graph, transit, LIMIT))).toBeNull()
  })

  it('starts no drive at the station next to work, where nobody rides', () => {
    expect(parkAndRide(stationGraph(0, twoWay))[0]).toBe(Infinity)
  })

  // A known approximation: X keeps its best total through station A (a 19 min
  // drive), so Y, 2 min behind X, cannot use station B (a 7 min drive, 37 min
  // in total).
  it('misses a slower station behind a node that a faster station owns', () => {
    const graph = makeCommuteGraph({
      nodeCount: 5,
      edges: [
        { start: 1, end: 3, meters: 19000 },
        { start: 2, end: 3, meters: 5000 },
        { start: 3, end: 4, meters: 2000 },
      ],
      stops: [
        { node: 0, line: 0, waitMinutes: 0 },
        { node: 1, line: 0, waitMinutes: 0 },
        { node: 2, line: 0, waitMinutes: 0 },
      ],
      rides: [
        { start: 1, end: 0, minutes: 2 },
        { start: 2, end: 0, minutes: 27 },
      ],
    })
    const search = searchParkAndRide(graph, searchFromWork(graph, 'car-train', 0, LIMIT), LIMIT)
    expect(search.minutes[3]).toBe(24)
    expect(search.minutes[4]).toBe(Infinity)
  })
})
