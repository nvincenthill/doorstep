// The same equirectangular projection as scripts/geo.py, so a distance in the
// hex detail agrees with the precomputed distance in hexes.bin.gz.
const REFERENCE_LATITUDE = 37.9
const METERS_PER_DEGREE_LAT = 110_540
const METERS_PER_DEGREE_LON = 111_320 * Math.cos((REFERENCE_LATITUDE * Math.PI) / 180)

export function distanceMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dx = (lon2 - lon1) * METERS_PER_DEGREE_LON
  const dy = (lat2 - lat1) * METERS_PER_DEGREE_LAT
  return Math.hypot(dx, dy)
}

const WALK_METERS_PER_MINUTE = 80

export function walkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / WALK_METERS_PER_MINUTE))
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`
  }
  // A 50 m slider step must stay distinct from the next 100 m mark.
  const precision = meters % 100 === 0 ? 1 : 2
  return `${(meters / 1000).toFixed(precision)} km`
}
