export const AMENITIES = [
  'grocery',
  'gym',
  'coffee',
  'park',
  'pharmacy',
  'school',
  'transit',
  'library',
] as const

export type Amenity = (typeof AMENITIES)[number]

export const AMENITY_LABELS: Readonly<Record<Amenity, string>> = {
  grocery: 'Grocery',
  gym: 'Gym',
  coffee: 'Coffee',
  park: 'Park',
  pharmacy: 'Pharmacy',
  school: 'School',
  transit: 'Rail station',
  library: 'Library',
}

export const DEFAULT_AMENITIES: ReadonlyArray<Amenity> = ['grocery', 'gym', 'coffee', 'park']

export function isAmenity(value: unknown): value is Amenity {
  return AMENITIES.some((amenity) => amenity === value)
}

export function toggleAmenity(selected: ReadonlyArray<Amenity>, amenity: Amenity): ReadonlyArray<Amenity> {
  const isSelected = selected.includes(amenity)
  return AMENITIES.filter((item) => (item === amenity ? !isSelected : selected.includes(item)))
}
