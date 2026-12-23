import { AVOID_TYPES, type AvoidType } from './avoid'
import type { AvoidTable } from './avoid-binary'

const STEP_METERS = 50
const TOO_FAR_CODE = 101

// Test data only. Each row gives the distances in meters of one hexagon. A type
// that is not in the row is too far.
export function makeAvoidTable(rows: ReadonlyArray<Partial<Record<AvoidType, number>>>): AvoidTable {
  const codes = AVOID_TYPES.flatMap((type) =>
    rows.map((row) => {
      const meters = row[type]
      return meters === undefined ? TOO_FAR_CODE : meters / STEP_METERS
    }),
  )
  return {
    count: rows.length,
    distanceStep: STEP_METERS,
    tooFarCode: TOO_FAR_CODE,
    names: ['Test site'],
    codes: Uint8Array.from(codes),
    nameIndexes: new DataView(new ArrayBuffer(codes.length * 2)),
  }
}
