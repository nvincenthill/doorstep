import { toggleAmenity, type Amenity } from './amenities'
import { toggleAvoidType, type AvoidType } from './avoid'
import type { Selection } from './scoring'

// A type can be in both lists (school). A place that the user wants near and
// far at the same time has no result, so the latest click wins.
export function selectAmenity(selection: Selection, amenity: Amenity): Selection {
  return {
    ...selection,
    amenities: toggleAmenity(selection.amenities, amenity),
    avoid: selection.avoid.filter((type) => type !== amenity),
  }
}

export function selectAvoidType(selection: Selection, type: AvoidType): Selection {
  return {
    ...selection,
    amenities: selection.amenities.filter((amenity) => amenity !== type),
    avoid: toggleAvoidType(selection.avoid, type),
  }
}
