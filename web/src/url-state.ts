import { AMENITIES, isAmenity, type Amenity } from './amenities'
import { AVOID_TYPES } from './avoid'
import type { RadiusOverrides, Selection } from './scoring'
import { AVOID_PAIRS } from './selection'

// The URL holds only what the person chose on the filters. The work address
// is private, so it is never in the URL.
export type UrlSelection = Pick<Selection, 'amenities' | 'radius' | 'radiusOverrides' | 'avoid' | 'avoidRadius'>

export interface Range {
  readonly min: number
  readonly max: number
}

export interface UrlLimits {
  readonly radius: Range
  readonly avoidRadius: Range
}

function amenityToken(selection: UrlSelection, amenity: Amenity): string {
  const own = selection.radiusOverrides[amenity]
  return own === undefined ? amenity : `${amenity}:${own}`
}

// Plain separators, so the link stays readable: #a=grocery,coffee:300&r=500
export function selectionToHash(selection: UrlSelection): string {
  const parts = [
    `a=${selection.amenities.map((amenity) => amenityToken(selection, amenity)).join(',')}`,
    `r=${selection.radius}`,
  ]
  const avoid = selection.avoid.length === 0 ? [] : [`x=${selection.avoid.join(',')}`, `xr=${selection.avoidRadius}`]
  return [...parts, ...avoid].join('&')
}

function hashParams(hash: string): ReadonlyMap<string, string> {
  const pairs = hash
    .replace(/^#/, '')
    .split('&')
    .filter((part) => part.includes('='))
    .map((part): [string, string] => {
      const [key = '', ...rest] = part.split('=')
      return [key, decodeURIComponent(rest.join('='))]
    })
  return new Map(pairs)
}

function numberInRange(text: string | undefined, range: Range): number | null {
  if (text === undefined || !/^\d+$/.test(text)) return null
  const value = Number(text)
  return value >= range.min && value <= range.max ? value : null
}

interface AmenityChoice {
  readonly amenity: Amenity
  readonly radius: number | null
}

function parseAmenity(token: string, range: Range): AmenityChoice | null {
  const [name, radius] = token.split(':')
  if (!isAmenity(name)) return null
  return { amenity: name, radius: numberInRange(radius, range) }
}

function parseAmenities(text: string, range: Range): ReadonlyArray<AmenityChoice> {
  return text
    .split(',')
    .map((token) => parseAmenity(token, range))
    .filter((choice) => choice !== null)
}

// A link with a bad value still opens: each bad part falls back to the
// default, and the good parts stay.
export function selectionFromHash(hash: string, fallback: UrlSelection, limits: UrlLimits): UrlSelection {
  const params = hashParams(hash)
  const amenityText = params.get('a')
  const choices = amenityText === undefined ? null : parseAmenities(amenityText, limits.radius)
  const avoidText = params.get('x')
  const avoidNames = avoidText === undefined ? [] : avoidText.split(',')
  const avoid = AVOID_TYPES.filter((type) => avoidNames.includes(type))
  const isRejected = (amenity: Amenity): boolean => avoid.some((type) => AVOID_PAIRS[amenity] === type)
  const chosen = choices === null ? fallback.amenities : choices.map((choice) => choice.amenity)
  const amenities = AMENITIES.filter((amenity) => chosen.includes(amenity) && !isRejected(amenity))
  const radius = numberInRange(params.get('r'), limits.radius) ?? fallback.radius
  const ownLimits = (choices ?? []).flatMap(({ amenity, radius: own }): ReadonlyArray<[Amenity, number]> =>
    own === null || own === radius || !amenities.includes(amenity) ? [] : [[amenity, own]],
  )
  const radiusOverrides: RadiusOverrides = Object.fromEntries(ownLimits)
  return {
    amenities,
    radius,
    radiusOverrides,
    avoid,
    avoidRadius: numberInRange(params.get('xr'), limits.avoidRadius) ?? fallback.avoidRadius,
  }
}
