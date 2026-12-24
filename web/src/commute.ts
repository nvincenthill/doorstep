import type { LonLat } from './hex-detail'

export const COMMUTE_MODES = ['walk', 'drive', 'transit', 'car-train'] as const
export type CommuteMode = (typeof COMMUTE_MODES)[number]

export const COMMUTE_MODE_LABELS: Readonly<Record<CommuteMode, string>> = {
  walk: 'Walk',
  drive: 'Drive',
  transit: 'Transit',
  'car-train': 'Car + train',
}

export const COMMUTE_MODE_HINTS: Readonly<Record<CommuteMode, string>> = {
  walk: 'Home to work',
  drive: 'Average, without traffic',
  transit: 'Average weekday',
  'car-train': 'Drive to BART or Caltrain',
}

// The largest value of the slider. A longer commute is "too long".
export const MAX_COMMUTE_MINUTES = 90
export const TOO_LONG_MINUTES = MAX_COMMUTE_MINUTES + 1

// Car + train: the longest drive to the station, and the time to park there.
export const MAX_DRIVE_MINUTES = 20
export const PARK_MINUTES = 3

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

// The commute of the selected hexagon or address, for the details.
export interface CommuteDetail {
  readonly mode: CommuteMode
  readonly workLabel: string
  readonly maxMinutes: number
  readonly minutes: number
  // Empty when there is no route in 90 minutes, or before the worker answers.
  readonly legs: ReadonlyArray<CommuteLeg>
}

export type CommuteGridName = keyof CommuteTimes
