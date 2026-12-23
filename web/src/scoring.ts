import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'

import { AMENITIES, type Amenity } from './amenities'
import { AVOID_TYPES, avoidKey, type AvoidType } from './avoid'
import type { AvoidTable } from './avoid-binary'
import type { HexTable } from './hex-binary'
import { themeValue } from './theme'

export interface Selection {
  readonly amenities: ReadonlyArray<Amenity>
  // The default walk limit, for each amenity without its own limit.
  readonly radius: number
  readonly radiusOverrides: RadiusOverrides
  readonly avoid: ReadonlyArray<AvoidType>
  readonly avoidRadius: number
  // Null without a work address, or when the commute times are not ready.
  readonly maxCommute: number | null
}

export type RadiusOverrides = Readonly<Partial<Record<Amenity, number>>>

export function radiusFor(selection: Selection, amenity: Amenity): number {
  return selection.radiusOverrides[amenity] ?? selection.radius
}

export function hasFilter(selection: Selection): boolean {
  return selection.amenities.length + selection.avoid.length > 0 || selection.maxCommute !== null
}

export interface MatchCounts {
  readonly all: number
  readonly some: number
}

export interface MatchColor {
  readonly light: string
  readonly dark: string
}

// Full matches have the most contrast with the basemap in each theme.
const PARTIAL_RAMP: ReadonlyArray<MatchColor> = [
  { light: '#cce3fd', dark: '#3666b3' },
  { light: '#b6d5f8', dark: '#3673c1' },
  { light: '#9dc8f7', dark: '#3680ce' },
  { light: '#90c0f5', dark: '#388edc' },
  { light: '#84b9f3', dark: '#449ce8' },
  { light: '#6aabf1', dark: '#50a9f5' },
  { light: '#519ced', dark: '#69bbff' },
]
export const ALL_MATCH_COLOR: MatchColor = { light: '#007343', dark: '#4af39a' }
const fullColor = themeValue(ALL_MATCH_COLOR.light, ALL_MATCH_COLOR.dark)
export const NO_MATCH_COLOR = 'rgba(0, 0, 0, 0)'

interface Threshold {
  readonly offset: number
  readonly maxCode: number
}

// A distance of code × step is within the radius when the code is at most
// floor(radius / step), so the hot loop compares bytes and does no math.
function thresholds(table: HexTable, selection: Selection): ReadonlyArray<Threshold> {
  return selection.amenities.map((amenity) => ({
    offset: AMENITIES.indexOf(amenity) * table.count,
    maxCode: Math.floor(radiusFor(selection, amenity) / table.distanceStep),
  }))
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

// A hexagon passes when its distance to each selected avoid type is at least the avoid radius.
function clearRejected(met: Uint8Array, avoidTable: AvoidTable, selection: Selection): Uint8Array {
  const minCode = Math.ceil(selection.avoidRadius / avoidTable.distanceStep)
  return selection.avoid.reduce((passed, type) => {
    const offset = AVOID_TYPES.indexOf(type) * avoidTable.count
    return passed.map((count, index) => ((avoidTable.codes[offset + index] ?? 0) < minCode ? 0 : count))
  }, met)
}

function clearLongCommutes(met: Uint8Array, commute: Uint8Array | null, maxCommute: number | null): Uint8Array {
  if (commute === null || maxCommute === null) return met
  return met.map((count, index) => ((commute[index] ?? Infinity) <= maxCommute ? count : 0))
}

interface Scores {
  readonly met: Uint8Array
  readonly total: number
}

function scoreHexes(
  table: HexTable,
  avoidTable: AvoidTable,
  selection: Selection,
  commute: Uint8Array | null,
): Scores | null {
  const amenityCount = selection.amenities.length
  if (!hasFilter(selection)) return null
  // With no amenity selected, each hexagon that passes is a full match.
  const total = Math.max(1, amenityCount)
  const scores =
    amenityCount === 0 ? new Uint8Array(table.count).fill(1) : metCounts(table, thresholds(table, selection))
  const farEnough = clearRejected(scores, avoidTable, selection)
  return { met: clearLongCommutes(farEnough, commute, selection.maxCommute), total }
}

function countScores(scores: Scores | null): MatchCounts {
  if (scores === null) return { all: 0, some: 0 }
  const all = scores.met.filter((count) => count === scores.total).length
  const some = scores.met.filter((count) => count > 0).length - all
  return { all, some }
}

export function countMatches(
  table: HexTable,
  avoidTable: AvoidTable,
  selection: Selection,
  commute: Uint8Array | null = null,
): MatchCounts {
  return countScores(scoreHexes(table, avoidTable, selection, commute))
}

export interface Summary {
  readonly counts: MatchCounts
  // An estimate: a hexagon counts all its addresses when its median passes.
  readonly addresses: number
}

// One scoring pass for both numbers, because the pass is the slow part of a slider step.
export function summarize(
  table: HexTable,
  avoidTable: AvoidTable,
  selection: Selection,
  addressCounts: Uint16Array,
  commute: Uint8Array | null,
): Summary {
  const scores = scoreHexes(table, avoidTable, selection, commute)
  const addresses =
    scores === null
      ? 0
      : scores.met.reduce((sum, count, index) => sum + (count === scores.total ? (addressCounts[index] ?? 0) : 0), 0)
  return { counts: countScores(scores), addresses }
}

export function partialColors(selectedCount: number): ReadonlyArray<MatchColor> {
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
    ['<=', ['get', amenity], radiusFor(selection, amenity)],
    1,
    0,
  ])
  const [first, ...rest] = terms
  if (first === undefined) return ['literal', 0]
  if (rest.length === 0) return first
  return ['+', first, ...rest]
}

function amenityColorExpression(selection: Selection): ExpressionSpecification | string {
  const total = selection.amenities.length
  if (total === 0) return fullColor
  const partialStops = partialColors(total).flatMap((color, index) => [index + 1, themeValue(color.light, color.dark)])
  return [
    'match',
    metExpression(selection),
    total,
    fullColor,
    0,
    NO_MATCH_COLOR,
    ...partialStops,
    NO_MATCH_COLOR,
  ]
}

// The GPU scores every hex from this expression, so a change of filter needs
// one style update and no loop over the features in JavaScript.
export function fillColorExpression(selection: Selection): ExpressionSpecification | string {
  if (!hasFilter(selection)) return NO_MATCH_COLOR
  const tooClose = selection.avoid.map((type): ExpressionSpecification => [
    '<',
    ['get', avoidKey(type)],
    selection.avoidRadius,
  ])
  const rejected: ReadonlyArray<ExpressionSpecification> =
    selection.maxCommute === null ? tooClose : [...tooClose, ['>', ['get', 'commute'], selection.maxCommute]]
  if (rejected.length === 0) return amenityColorExpression(selection)
  return ['case', ['any', ...rejected], NO_MATCH_COLOR, amenityColorExpression(selection)]
}
