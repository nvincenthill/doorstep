import type { LonLat } from './hex-detail'

export const COMMUTE_MODES = ['walk', 'drive', 'transit'] as const
export type CommuteMode = (typeof COMMUTE_MODES)[number]

export const COMMUTE_MODE_LABELS: Readonly<Record<CommuteMode, string>> = {
  walk: 'Walk',
  drive: 'Drive',
  transit: 'Transit',
}

// The largest value of the slider. A longer commute is "too long".
export const MAX_COMMUTE_MINUTES = 90
export const TOO_LONG_MINUTES = MAX_COMMUTE_MINUTES + 1

export interface Workplace extends LonLat {
  readonly label: string
}

export type CommuteLegKind = 'walk' | 'wait' | 'ride' | 'drive'

export interface CommuteLeg {
  readonly kind: CommuteLegKind
  readonly minutes: number
  // The line, for example "AC Transit 51B". Null for a walk or a drive.
  readonly line: string | null
}

// One byte of minutes for each hexagon, in the cell order of each grid.
export interface CommuteTimes {
  readonly overview: Uint8Array
  readonly detail: Uint8Array
}

export type CommuteGridName = keyof CommuteTimes
