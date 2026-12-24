import type { CommuteLeg, CommuteMode, CommuteTimes } from './commute'
import type { CommuteRequest, CommuteResponse, CommuteSpot } from './commute-engine'
import type { LonLat } from './hex-detail'

export interface CommuteHandlers {
  onTimes(times: CommuteTimes): void
  onLegs(spot: CommuteSpot, legs: ReadonlyArray<CommuteLeg>): void
  onError(message: string): void
}

export interface CommuteClient {
  findTimes(work: LonLat, mode: CommuteMode): void
  findLegs(spot: CommuteSpot): void
  // Ignore the result of a search that still runs.
  cancel(): void
}

export interface CommuteWorker {
  postMessage(request: CommuteRequest): void
  onMessage(listener: (response: CommuteResponse) => void): void
  onError(listener: (message: string) => void): void
}

export function startCommuteWorker(): CommuteWorker {
  const worker = new Worker(new URL('./commute-worker.ts', import.meta.url), { type: 'module' })
  return {
    postMessage: (request) => worker.postMessage(request),
    onMessage: (listener) =>
      worker.addEventListener('message', (event: MessageEvent<CommuteResponse>) => listener(event.data)),
    onError: (listener) => worker.addEventListener('error', (event) => listener(event.message)),
  }
}

export function createCommuteClient(
  startWorker: () => CommuteWorker,
  dataFolder: string,
  handlers: CommuteHandlers,
): CommuteClient {
  let worker: CommuteWorker | null = null
  // A person can change the address or the mode before the search is done. Only
  // the answer to the newest search counts.
  let latest = 0
  let active = false

  const receive = (response: CommuteResponse): void => {
    if (!active || response.search !== latest) return
    if (response.kind === 'times') handlers.onTimes(response.times)
    else if (response.kind === 'legs') handlers.onLegs(response.spot, response.legs)
    else handlers.onError(response.message)
  }
  const workerFailed = (message: string): void => {
    // A worker whose script failed to load cannot answer the next request.
    worker = null
    if (!active) return
    active = false
    handlers.onError(message || 'The search did not start')
  }
  const send = (request: CommuteRequest): void => {
    try {
      if (worker === null) {
        const next = startWorker()
        worker = next
        next.onMessage(receive)
        next.onError((message) => {
          if (worker === next) workerFailed(message)
        })
      }
      worker.postMessage(request)
    } catch (error: unknown) {
      workerFailed(error instanceof Error ? error.message : '')
    }
  }
  return {
    findTimes: (work, mode) => {
      latest += 1
      active = true
      send({ kind: 'times', search: latest, work: { lon: work.lon, lat: work.lat }, mode, dataFolder })
    },
    findLegs: (spot) => {
      if (active) send({ kind: 'legs', search: latest, spot })
    },
    cancel: () => {
      active = false
    },
  }
}
