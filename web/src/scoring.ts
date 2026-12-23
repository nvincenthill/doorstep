import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'

import { AMENITIES, type Amenity } from './amenities'
import type { HexTable } from './hex-binary'

export interface Selection {
  readonly amenities: ReadonlyArray<Amenity>
  readonly radius: number
}

export interface MatchCounts {
  readonly all: number
  readonly some: number
}

// Steps 100–350 of the reference sequential blue ramp for "some". The gap to
// step 700 for "all" is large on purpose, so full matches stand out at a glance.
const PARTIAL_RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced'] as const
export const ALL_MATCH_COLOR = '#0e3d7e'
export const NO_MATCH_COLOR = 'rgba(0, 0, 0, 0)'

interface Threshold {
  readonly offset: number
  readonly maxCode: number
}

// A distance of code × step is within the radius when the code is at most
// floor(radius / step), so the hot loop compares bytes and does no math.
function thresholds(table: HexTable, selection: Selection): ReadonlyArray<Threshold> {
  const maxCode = Math.floor(selection.radius / table.distanceStep)
  return selection.amenities.map((amenity) => ({ offset: AMENITIES.indexOf(amenity) * table.count, maxCode }))
}

function metAt(table: HexTable, limits: ReadonlyArray<Threshold>, index: number): number {
  return limits.reduce((met, limit) => met + ((table.codes[limit.offset + index] ?? Infinity) <= limit.maxCode ? 1 : 0), 0)
}

export function countMet(table: HexTable, index: number, selection: Selection): number {
  return metAt(table, thresholds(table, selection), index)
}

// One typed-array pass for each selected amenity, then one pass to count. The
// summary runs this over 382k hexes on each slider frame, so it avoids a
// callback and an object for each hex and amenity.
function metCounts(table: HexTable, limits: ReadonlyArray<Threshold>): Uint8Array {
  return limits.reduce(
    (met, limit) => met.map((count, index) => count + ((table.codes[limit.offset + index] ?? Infinity) <= limit.maxCode ? 1 : 0)),
    new Uint8Array(table.count),
  )
}

export function countMatches(table: HexTable, selection: Selection): MatchCounts {
  const total = selection.amenities.length
  if (total === 0) return { all: 0, some: 0 }
  const met = metCounts(table, thresholds(table, selection))
  const all = met.filter((count) => count === total).length
  const some = met.filter((count) => count > 0).length - all
  return { all, some }
}

export function partialColors(selectedCount: number): ReadonlyArray<string> {
  const partialSteps = Math.max(0, selectedCount - 1)
  return Array.from({ length: partialSteps }, (_, index) => {
    const position = partialSteps === 1 ? 0 : index / (partialSteps - 1)
    const rampIndex = Math.round(position * (PARTIAL_RAMP.length - 1))
    return PARTIAL_RAMP[rampIndex] ?? ALL_MATCH_COLOR
  })
}

function metExpression(selection: Selection): ExpressionSpecification {
  const terms: ExpressionSpecification[] = selection.amenities.map((amenity) => [
    'case',
    ['<=', ['get', amenity], selection.radius],
    1,
    0,
  ])
  const [first, ...rest] = terms
  if (first === undefined) return ['literal', 0]
  if (rest.length === 0) return first
  return ['+', first, ...rest]
}

// The GPU scores every hex from this expression, so a change of filter needs
// one style update and no loop over the features in JavaScript.
export function fillColorExpression(selection: Selection): ExpressionSpecification | string {
  const total = selection.amenities.length
  if (total === 0) return NO_MATCH_COLOR
  const partialStops = partialColors(total).flatMap((color, index) => [index + 1, color])
  return [
    'match',
    metExpression(selection),
    total,
    ALL_MATCH_COLOR,
    0,
    NO_MATCH_COLOR,
    ...partialStops,
    NO_MATCH_COLOR,
  ]
}
