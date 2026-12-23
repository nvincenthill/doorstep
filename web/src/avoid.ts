export const AVOID_TYPES = [
  'airport',
  'power_plant',
  'freeway',
  'rail_track',
  'industrial',
  'landfill',
  'school',
  'nightlife',
] as const

export type AvoidType = (typeof AVOID_TYPES)[number]

export const AVOID_LABELS: Readonly<Record<AvoidType, string>> = {
  airport: 'Airport',
  power_plant: 'Power plant',
  freeway: 'Freeway',
  rail_track: 'Rail track',
  industrial: 'Industrial area',
  landfill: 'Landfill or quarry',
  school: 'School',
  nightlife: 'Bar or nightclub',
}

export type AvoidKey = `avoid_${AvoidType}`

// Feature properties hold amenities and avoid types, so an avoid key needs its own prefix.
export function avoidKey(type: AvoidType): AvoidKey {
  return `avoid_${type}`
}

export function toggleAvoidType(selected: ReadonlyArray<AvoidType>, type: AvoidType): ReadonlyArray<AvoidType> {
  const isSelected = selected.includes(type)
  return AVOID_TYPES.filter((item) => (item === type ? !isSelected : selected.includes(item)))
}
