import { describe, expect, it } from 'vitest'

import { TOO_LONG_MINUTES } from './commute'
import { createCommuteEngine, type CommuteData } from './commute-engine'
import { makeCommuteGraph } from './commute-fixture'
import { nodePosition } from './commute-search'

const graph = makeCommuteGraph({ nodeCount: 3, edges: [{ start: 0, end: 1, meters: 1050 }] })
const homes = { node: Uint32Array.of(0, 1, 2), meters: new Uint16Array(3) }
const data: CommuteData = { graph, homes: { detail: homes, overview: homes } }
const times = { kind: 'times', search: 1, work: nodePosition(graph, 1), mode: 'walk', dataFolder: '/data/' } as const

describe('createCommuteEngine', () => {
  it('gives the minutes of both grids', async () => {
    const response = await createCommuteEngine(() => Promise.resolve(data))(times)
    const minutes = Uint8Array.of(11, 0, TOO_LONG_MINUTES)
    expect(response).toEqual({ kind: 'times', search: 1, times: { overview: minutes, detail: minutes } })
  })

  it('gives legs that add up to the shown total', async () => {
    const answer = createCommuteEngine(() => Promise.resolve(data))
    await answer(times)
    const spot = { grid: 'detail', index: 0 } as const
    expect(await answer({ kind: 'legs', search: 1, spot })).toEqual({
      kind: 'legs',
      search: 1,
      spot,
      legs: [{ kind: 'walk', minutes: 11, line: null }],
    })
  })

  it('gives no legs for a home with no route, or for an old search', async () => {
    const answer = createCommuteEngine(() => Promise.resolve(data))
    await answer(times)
    const spot = { grid: 'detail', index: 2 } as const
    expect(await answer({ kind: 'legs', search: 1, spot })).toMatchObject({ legs: [] })
    expect(await answer({ kind: 'legs', search: 0, spot })).toBeNull()
  })

  it('reports a failed download and tries again on the next request', async () => {
    const downloads = [Promise.reject(new Error('404')), Promise.resolve(data)][Symbol.iterator]()
    const answer = createCommuteEngine(() => downloads.next().value ?? Promise.resolve(data))
    expect(await answer(times)).toEqual({ kind: 'error', search: 1, message: '404' })
    expect(await answer({ ...times, search: 2 })).toMatchObject({ kind: 'times', search: 2 })
  })
})

describe('createCommuteEngine in the Car + train mode', () => {
  // Work is node 0 and BART station S is node 1, a 10 min ride with a 2 min
  // wait. Home 2 is a 10 km drive from S. Node 3 is far from everything.
  const parkGraph = makeCommuteGraph({
    nodeCount: 4,
    edges: [{ start: 1, end: 2, meters: 10000 }],
    stops: [
      { node: 0, line: 0, waitMinutes: 2 },
      { node: 1, line: 0, waitMinutes: 2 },
    ],
    rides: [{ start: 1, end: 0, minutes: 10 }],
  })
  const parkHomes = { node: Uint32Array.of(0, 1, 2, 3), meters: new Uint16Array(4) }
  const parkData: CommuteData = { graph: parkGraph, homes: { detail: parkHomes, overview: parkHomes } }
  const request = { ...times, work: nodePosition(parkGraph, 0), mode: 'car-train' } as const

  it('gives the shorter of the car trip and the transit trip', async () => {
    const response = await createCommuteEngine(() => Promise.resolve(parkData))(request)
    const minutes = Uint8Array.of(0, 12, 25, TOO_LONG_MINUTES)
    expect(response).toEqual({ kind: 'times', search: 1, times: { overview: minutes, detail: minutes } })
  })

  it('gives the legs of the car trip', async () => {
    const answer = createCommuteEngine(() => Promise.resolve(parkData))
    await answer(request)
    const spot = { grid: 'detail', index: 2 } as const
    expect(await answer({ kind: 'legs', search: 1, spot })).toEqual({
      kind: 'legs',
      search: 1,
      spot,
      legs: [
        { kind: 'drive', minutes: 10, line: null },
        { kind: 'walk', minutes: 3, line: null },
        { kind: 'wait', minutes: 2, line: 'BART Yellow' },
        { kind: 'ride', minutes: 10, line: 'BART Yellow' },
      ],
    })
  })
})
