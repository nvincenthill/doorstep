import {
  MAX_COMMUTE_MINUTES,
  TOO_LONG_MINUTES,
  type CommuteGridName,
  type CommuteLeg,
  type CommuteMode,
  type CommuteTimes,
} from './commute'
import type { CommuteGraph, HomeTable } from './commute-binary'
import {
  gridMinutes,
  legsToWork,
  nearestHomeNode,
  roundLegs,
  searchFromWork,
  searchParkAndRide,
  type CommuteSearch,
  type ParkAndRideSearch,
} from './commute-search'
import type { LonLat } from './hex-detail'

export interface TimesRequest {
  readonly kind: 'times'
  readonly search: number
  readonly work: LonLat
  readonly mode: CommuteMode
  // The full URL. The worker script is in a different folder than the page, so
  // a relative URL does not work there.
  readonly dataFolder: string
}

export interface CommuteSpot {
  readonly grid: CommuteGridName
  readonly index: number
}

export interface LegsRequest {
  readonly kind: 'legs'
  // The search that the legs belong to.
  readonly search: number
  readonly spot: CommuteSpot
}

export type CommuteRequest = TimesRequest | LegsRequest

export type CommuteResponse =
  | { readonly kind: 'times'; readonly search: number; readonly times: CommuteTimes }
  | {
      readonly kind: 'legs'
      readonly search: number
      readonly spot: CommuteSpot
      readonly legs: ReadonlyArray<CommuteLeg>
    }
  | { readonly kind: 'error'; readonly search: number; readonly message: string }

export interface CommuteData {
  readonly graph: CommuteGraph
  readonly homes: Readonly<Record<CommuteGridName, HomeTable>>
}

export type CommuteEngine = (request: CommuteRequest) => Promise<CommuteResponse | null>

interface FinishedSearch {
  readonly id: number
  readonly result: CommuteSearch
  // Only in the Car + train mode.
  readonly parkAndRide: ParkAndRideSearch | null
  readonly times: CommuteTimes
}

// Answers the requests of the page. It keeps the last search, because the legs
// of a home come from it.
export function createCommuteEngine(loadData: (dataFolder: string) => Promise<CommuteData>): CommuteEngine {
  let data: Promise<CommuteData> | null = null
  let last: FinishedSearch | null = null

  const load = (dataFolder: string): Promise<CommuteData> => {
    // After a failed download, the next request must try again.
    data ??= loadData(dataFolder).catch((error: unknown) => {
      data = null
      throw error
    })
    return data
  }
  const findTimes = async (request: TimesRequest): Promise<CommuteResponse> => {
    const { graph, homes } = await load(request.dataFolder)
    const workNode = nearestHomeNode(graph, homes.detail, request.work)
    const result = searchFromWork(graph, request.mode, workNode, MAX_COMMUTE_MINUTES)
    const parkAndRide = request.mode === 'car-train' ? searchParkAndRide(graph, result, MAX_COMMUTE_MINUTES) : null
    const times = {
      overview: gridMinutes(graph, result, homes.overview, parkAndRide),
      detail: gridMinutes(graph, result, homes.detail, parkAndRide),
    }
    last = { id: request.search, result, parkAndRide, times }
    return { kind: 'times', search: request.search, times }
  }
  const findLegs = async (request: LegsRequest): Promise<CommuteResponse | null> => {
    const finished = last
    if (data === null || finished === null || finished.id !== request.search) return null
    const { graph, homes } = await data
    const { grid, index } = request.spot
    const total = finished.times[grid][index] ?? TOO_LONG_MINUTES
    const node = homes[grid].node[index]
    const meters = homes[grid].meters[index]
    const legs = node === undefined ? null : legsToWork(graph, finished.result, node, meters, finished.parkAndRide)
    const rounded = legs === null || total === TOO_LONG_MINUTES ? [] : roundLegs(legs, total)
    return { kind: 'legs', search: request.search, spot: request.spot, legs: rounded }
  }
  return async (request) => {
    try {
      return request.kind === 'times' ? await findTimes(request) : await findLegs(request)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { kind: 'error', search: request.search, message }
    }
  }
}
