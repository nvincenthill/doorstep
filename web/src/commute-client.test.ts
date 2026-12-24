import { describe, expect, it, vi } from 'vitest'

import { createCommuteClient, type CommuteWorker } from './commute-client'
import type { CommuteRequest, CommuteResponse } from './commute-engine'

const work = { lon: -122, lat: 37 }
const times = { overview: Uint8Array.of(1), detail: Uint8Array.of(2) }

function setUp() {
  const events = new EventTarget()
  const postMessage = vi.fn<(request: CommuteRequest) => void>()
  const worker: CommuteWorker = {
    postMessage,
    onMessage: (listener) =>
      events.addEventListener('message', (event) => {
        if (event instanceof MessageEvent) listener(event.data)
      }),
    onError: (listener) => events.addEventListener('error', () => listener('Worker failed')),
  }
  const startWorker = vi.fn(() => worker)
  const handlers = { onTimes: vi.fn(), onLegs: vi.fn(), onError: vi.fn() }
  const client = createCommuteClient(startWorker, '/data/', handlers)
  const respond = (data: CommuteResponse): boolean => events.dispatchEvent(new MessageEvent('message', { data }))
  const fail = (): boolean => events.dispatchEvent(new Event('error'))
  return { client, handlers, postMessage, respond, startWorker, fail }
}

describe('createCommuteClient', () => {
  it('starts the worker one time, on the first search', () => {
    const { client, startWorker } = setUp()
    expect(startWorker).not.toHaveBeenCalled()
    client.findTimes(work, 'walk')
    client.findTimes(work, 'drive')
    expect(startWorker).toHaveBeenCalledTimes(1)
  })

  it('discards the result of an old search', () => {
    const { client, handlers, respond } = setUp()
    client.findTimes(work, 'walk')
    client.findTimes(work, 'drive')
    respond({ kind: 'times', search: 1, times })
    expect(handlers.onTimes).not.toHaveBeenCalled()
    respond({ kind: 'times', search: 2, times })
    expect(handlers.onTimes).toHaveBeenCalledWith(times)
  })

  it('discards the result after a cancel', () => {
    const { client, handlers, respond } = setUp()
    client.findTimes(work, 'walk')
    client.cancel()
    respond({ kind: 'times', search: 1, times })
    expect(handlers.onTimes).not.toHaveBeenCalled()
  })

  it('asks for the legs of the newest search', () => {
    const { client, handlers, postMessage, respond } = setUp()
    const spot = { grid: 'detail', index: 3 } as const
    client.findTimes(work, 'walk')
    client.findLegs(spot)
    expect(postMessage).toHaveBeenLastCalledWith({ kind: 'legs', search: 1, spot })
    respond({ kind: 'legs', search: 1, spot, legs: [] })
    expect(handlers.onLegs).toHaveBeenCalledWith(spot, [])
  })

  it('reports an error of the newest search', () => {
    const { client, handlers, respond } = setUp()
    client.findTimes(work, 'walk')
    respond({ kind: 'error', search: 1, message: '404' })
    expect(handlers.onError).toHaveBeenCalledWith('404')
  })

  it('starts a new worker after a script failure and ignores the old result', () => {
    const { client, handlers, respond, startWorker, fail } = setUp()
    client.findTimes(work, 'walk')
    fail()
    expect(handlers.onError).toHaveBeenCalledWith('Worker failed')
    respond({ kind: 'times', search: 1, times })
    expect(handlers.onTimes).not.toHaveBeenCalled()
    client.findTimes(work, 'drive')
    expect(startWorker).toHaveBeenCalledTimes(2)
  })

  it('can retry a worker that did not start', () => {
    const { client, startWorker, handlers, respond } = setUp()
    startWorker.mockImplementationOnce(() => {
      throw new Error('Unavailable')
    })
    client.findTimes(work, 'transit')
    expect(handlers.onError).toHaveBeenCalledWith('Unavailable')
    client.findTimes(work, 'walk')
    respond({ kind: 'times', search: 2, times })
    expect(handlers.onTimes).toHaveBeenCalledWith(times)
  })

  it('ignores worker errors and requests for legs after a cancel', () => {
    const { client, handlers, postMessage, fail } = setUp()
    client.findTimes(work, 'walk')
    client.cancel()
    fail()
    client.findLegs({ grid: 'detail', index: 1 })
    expect(handlers.onError).not.toHaveBeenCalled()
    expect(postMessage).toHaveBeenCalledTimes(1)
  })
})
