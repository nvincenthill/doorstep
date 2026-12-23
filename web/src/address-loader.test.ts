import { describe, expect, it, vi } from 'vitest'

import type { AddressChunkInfo } from './address-binary'
import { chunksInBounds, createChunkCache, type LoadedChunk } from './address-loader'

function info(cell: string, west = 0): AddressChunkInfo {
  return { cell, count: 0, bounds: { west, south: 0, east: west + 1, north: 1 } }
}

function loadedChunk(cell: string): LoadedChunk {
  return {
    chunk: { cell, count: 0, distanceStep: 10, lon: new Float64Array(), lat: new Float64Array(), codes: new Uint8Array() },
    text: { streets: [], cities: [], number: [], street: [], city: [] },
  }
}

describe('chunksInBounds', () => {
  const chunks = [info('a', 0), info('b', 2), info('c', 4)]

  it('keeps the chunks that touch the view', () => {
    const view = { west: 0.5, south: 0.2, east: 2.5, north: 0.8 }
    expect(chunksInBounds(chunks, view).map((chunk) => chunk.cell)).toEqual(['a', 'b'])
  })

  it('returns nothing for a view outside all chunks', () => {
    expect(chunksInBounds(chunks, { west: 10, south: 10, east: 11, north: 11 })).toEqual([])
  })
})

describe('createChunkCache', () => {
  it('fetches each chunk one time, also for two requests at the same time', async () => {
    const fetchChunk = vi.fn((chunk: AddressChunkInfo) => Promise.resolve(loadedChunk(chunk.cell)))
    const cache = createChunkCache(fetchChunk, 4)
    await Promise.all([cache.load(info('a')), cache.load(info('a'))])
    await cache.load(info('a'))
    expect(fetchChunk).toHaveBeenCalledTimes(1)
    expect(cache.peek('a')?.chunk.cell).toBe('a')
  })

  it('drops the chunk that was used least recently', async () => {
    const cache = createChunkCache((chunk) => Promise.resolve(loadedChunk(chunk.cell)), 2)
    await cache.load(info('a'))
    await cache.load(info('b'))
    await cache.load(info('a'))
    await cache.load(info('c'))
    expect(cache.peek('a')).toBeDefined()
    expect(cache.peek('b')).toBeUndefined()
    expect(cache.peek('c')).toBeDefined()
  })

  it('fetches again after a failure', async () => {
    const fetchChunk = vi
      .fn<(chunk: AddressChunkInfo) => Promise<LoadedChunk>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(loadedChunk('a'))
    const cache = createChunkCache(fetchChunk, 2)
    await expect(cache.load(info('a'))).rejects.toThrow('offline')
    expect(cache.peek('a')).toBeUndefined()
    await expect(cache.load(info('a'))).resolves.toMatchObject({ chunk: { cell: 'a' } })
  })
})
