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
