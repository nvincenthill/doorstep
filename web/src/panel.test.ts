import { describe, expect, it } from 'vitest'

import { summaryHeadline } from './panel'
import type { Selection } from './scoring'

const empty: Selection = { amenities: [], radius: 500, avoid: [], avoidRadius: 1000 }
const counts = { all: 100, some: 5 }

describe('summaryHeadline', () => {
  it('describes amenities, avoid types and both', () => {
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym', 'park'] }, 1)).toBe('100 km² has all 2')
    expect(summaryHeadline(counts, { ...empty, avoid: ['airport'] }, 1)).toBe('100 km² is far enough away')
    expect(summaryHeadline(counts, { ...empty, amenities: ['gym'], avoid: ['airport'] }, 1)).toBe(
      '100 km² has all 1 and avoids 1',
    )
  })

  it('gives a next step when nothing is selected or nothing passes', () => {
    expect(summaryHeadline({ all: 0, some: 0 }, empty, 1)).toMatch(/Select/)
    expect(summaryHeadline({ all: 0, some: 0 }, { ...empty, amenities: ['gym'] }, 1)).toMatch(/larger radius/)
    expect(summaryHeadline({ all: 0, some: 0 }, { ...empty, avoid: ['airport'] }, 1)).toMatch(/shorter distance/)
  })
})
