// The order is the byte order of the data files (scripts/amenities.py).
export const AMENITIES = [
  'grocery',
  'convenience',
  'pharmacy',
  'bank',
  'farmers_market',
  'transit',
  'doctor',
  'childcare',
  'elementary_school',
  'high_school',
  'library',
  'park',
  'dog_park',
  'gym',
  'swimming_pool',
  'restaurant',
  'coffee',
  'bar',
  'movie_theater',
] as const

export type Amenity = (typeof AMENITIES)[number]

export const AMENITY_LABELS: Readonly<Record<Amenity, string>> = {
  grocery: 'Grocery',
  convenience: 'Convenience store',
  pharmacy: 'Pharmacy',
  bank: 'Bank',
  farmers_market: 'Farmers market',
  transit: 'Rail station',
  doctor: 'Doctor or urgent care',
  childcare: 'Childcare',
  elementary_school: 'Elementary school',
  high_school: 'High school',
  library: 'Library',
  park: 'Park',
  dog_park: 'Dog park',
  gym: 'Gym',
  swimming_pool: 'Swimming pool',
  restaurant: 'Restaurant',
  coffee: 'Coffee',
  bar: 'Bar',
  movie_theater: 'Movie theater',
}

export interface AmenityGroup {
  readonly title: string
  readonly amenities: ReadonlyArray<Amenity>
}

export const AMENITY_GROUPS: ReadonlyArray<AmenityGroup> = [
  { title: 'Daily needs', amenities: ['grocery', 'convenience', 'pharmacy', 'bank', 'farmers_market', 'transit'] },
  { title: 'Health and family', amenities: ['doctor', 'childcare', 'elementary_school', 'high_school', 'library'] },
  { title: 'Outdoors and fitness', amenities: ['park', 'dog_park', 'gym', 'swimming_pool'] },
  { title: 'Going out', amenities: ['restaurant', 'coffee', 'bar', 'movie_theater'] },
]

export const DEFAULT_AMENITIES: ReadonlyArray<Amenity> = ['grocery', 'gym', 'coffee', 'park']

export function isAmenity(value: unknown): value is Amenity {
  return AMENITIES.some((amenity) => amenity === value)
}

export function toggleAmenity(selected: ReadonlyArray<Amenity>, amenity: Amenity): ReadonlyArray<Amenity> {
  const isSelected = selected.includes(amenity)
  return AMENITIES.filter((item) => (item === amenity ? !isSelected : selected.includes(item)))
}
