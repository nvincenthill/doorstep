import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'

import { AMENITIES, type Amenity } from './amenities'
import type { HexRecord } from './data'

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

function amenityIndex(amenity: Amenity): number {
  return AMENITIES.indexOf(amenity)
}

export function countMet(hex: HexRecord, selection: Selection): number {
  return selection.amenities.filter(
    (amenity) => (hex.distances[amenityIndex(amenity)] ?? Infinity) <= selection.radius,
  ).length
}

export function countMatches(hexes: ReadonlyArray<HexRecord>, selection: Selection): MatchCounts {
  const total = selection.amenities.length
  return hexes.reduce<MatchCounts>(
    (counts, hex) => {
      const met = countMet(hex, selection)
      if (total > 0 && met === total) return { ...counts, all: counts.all + 1 }
      if (met > 0) return { ...counts, some: counts.some + 1 }
      return counts
    },
    { all: 0, some: 0 },
  )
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
