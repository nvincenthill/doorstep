import { toggleAmenity, type Amenity } from './amenities'
import { toggleAvoidType, type AvoidType } from './avoid'
import type { RadiusOverrides, Selection } from './scoring'

// A place that the user wants near and far at the same time has no result, so
// the latest click wins over its pair in the other list.
export const AVOID_PAIRS: Readonly<Partial<Record<Amenity, AvoidType>>> = {
  elementary_school: 'school',
  high_school: 'school',
  bar: 'nightlife',
}

function isPaired(amenity: Amenity, type: AvoidType): boolean {
  return AVOID_PAIRS[amenity] === type
}

function withoutOverride(overrides: RadiusOverrides, amenity: Amenity): RadiusOverrides {
  return Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== amenity))
}

// An amenity that the user removes forgets its own limit, so it comes back with the default.
export function selectAmenity(selection: Selection, amenity: Amenity): Selection {
  return {
    ...selection,
    amenities: toggleAmenity(selection.amenities, amenity),
    radiusOverrides: withoutOverride(selection.radiusOverrides, amenity),
    avoid: selection.avoid.filter((type) => !isPaired(amenity, type)),
  }
}

export function selectAvoidType(selection: Selection, type: AvoidType): Selection {
  const amenities = selection.amenities.filter((amenity) => !isPaired(amenity, type))
  return {
    ...selection,
    amenities,
    radiusOverrides: selection.amenities
      .filter((amenity) => isPaired(amenity, type))
      .reduce(withoutOverride, selection.radiusOverrides),
    avoid: toggleAvoidType(selection.avoid, type),
  }
}

// Wait for the end of a drag. A slider can pass an own limit on the way to another value.
export function commitDefaultRadius(selection: Selection, radius: number): Selection {
  const radiusOverrides = Object.fromEntries(Object.entries(selection.radiusOverrides).filter(([, own]) => own !== radius))
  return { ...selection, radius, radiusOverrides }
}

// A limit equal to the default is no override, so the row does not show it as its own.
export function setAmenityRadius(selection: Selection, amenity: Amenity, radius: number | null): Selection {
  const others = withoutOverride(selection.radiusOverrides, amenity)
  const radiusOverrides = radius === null || radius === selection.radius ? others : { ...others, [amenity]: radius }
  return { ...selection, radiusOverrides }
}
