import type { AddressChunk, AddressChunkInfo, AddressText } from './address-binary'
import type { Bounds } from './hex-viewport'

export interface LoadedChunk {
  readonly chunk: AddressChunk
  readonly text: AddressText
}

export interface ChunkCache {
  load(info: AddressChunkInfo): Promise<LoadedChunk>
  peek(cell: string): LoadedChunk | undefined
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.west <= b.east && b.west <= a.east && a.south <= b.north && b.south <= a.north
}

export function chunksInBounds(chunks: ReadonlyArray<AddressChunkInfo>, view: Bounds): ReadonlyArray<AddressChunkInfo> {
  return chunks.filter((chunk) => overlaps(chunk.bounds, view))
}

// Keep the last few chunks, so a pan back and forth does not fetch again, and
// a long session does not keep every chunk it has seen.
export function createChunkCache(
  fetchChunk: (info: AddressChunkInfo) => Promise<LoadedChunk>,
  maxChunks: number,
): ChunkCache {
  const loaded = new Map<string, LoadedChunk>()
  const pending = new Map<string, Promise<LoadedChunk>>()
  const remember = (cell: string, value: LoadedChunk): void => {
    loaded.delete(cell)
    loaded.set(cell, value)
    const oldest = loaded.keys().next().value
    if (loaded.size > maxChunks && oldest !== undefined) loaded.delete(oldest)
  }
  return {
    peek: (cell) => loaded.get(cell),
    load: (info) => {
      const hit = loaded.get(info.cell)
      if (hit !== undefined) {
        remember(info.cell, hit)
        return Promise.resolve(hit)
      }
      const inFlight = pending.get(info.cell)
      if (inFlight !== undefined) return inFlight
      const request = fetchChunk(info)
        .then((value) => {
          remember(info.cell, value)
          return value
        })
        .finally(() => pending.delete(info.cell))
      pending.set(info.cell, request)
      return request
    },
  }
}
