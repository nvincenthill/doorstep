import type { Amenity } from './amenities'

const ICON_PATHS: Readonly<Record<Amenity, string>> = {
  grocery: 'M3 9h18l-2.5 11h-13L3 9Zm-1 0h20M6 9l4-6m8 6-4-6m-5 10 .5 3m5.5-3-.5 3',
  convenience: 'M4 10v10h16V10M3 10l2-6h14l2 6H3Zm6 10v-5h6v5',
  pharmacy: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z',
  bank: 'M3 9l9-5 9 5H3Zm2 0v8m4.7-8v8m4.6-8v8M19 9v8M3 17h18M2 21h20',
  farmers_market: 'M12 8C9 6 4 7 4 13c0 4 3 8 6 8 1 0 1.2-.5 2-.5s1 .5 2 .5c3 0 6-4 6-8 0-6-5-7-8-5Zm0 0q0-3 3-5',
  transit: 'M5 6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3V6Zm0 5h14M12 4v7m-4 4h.6m6.8 0h.6m-7 3-3 4m9-4 3 4',
  doctor: 'M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11ZM7 12h3l1.5-2 2 4 1.5-2h2',
  childcare: 'M3 11h14a7 7 0 0 1-14 0Zm0 0a7 7 0 0 1 7-7v7m7 0 2-4h2M6 21h.01M14 21h.01',
  elementary_school: 'M6 8a6 6 0 0 1 12 0v13H6V8Zm3-5h6M6 13h12m-8 0v3h4v-3',
  high_school: 'm2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7',
  library: 'M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2Zm0 0v14',
  park: 'M12 2 6 10h3l-5 7h16l-5-7h3L12 2Zm0 15v5m-4 0h8',
  dog_park:
    'M7 18c0-3 2.5-5 5-5s5 2 5 5c0 2-2 2-5 2s-5 0-5-2ZM4.5 10a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0m12 0a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0M8 5.5a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0m5 0a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0',
  gym: 'M7 7v10H4V7h3Zm13 0v10h-3V7h3ZM2 10v4m20-4v4M7 12h10M7 5v14M17 5v14',
  swimming_pool: 'M2 17q2.5-2 5 0t5 0 5 0 5 0M2 21q2.5-2 5 0t5 0 5 0 5 0M8 15V5a2 2 0 0 1 4 0m4 10V5a2 2 0 0 0-4 0M8 8h8m-8 4h8',
  restaurant: 'M6 3v6a2 2 0 0 0 4 0V3M8 3v18m9 0V3c-2 1-3 4-3 9h3',
  coffee: 'M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V8Zm14 1h2a3 3 0 1 1 0 6h-2M3 21h15M7 3v2m4-2v2m4-2v2',
  bar: 'M4 4h16l-8 9-8-9Zm8 9v8m-4 0h8M7 7h10',
  movie_theater: 'M3 10h18v10H3V10Zm0 0-.7-4.5L19 3l.8 4.5L3 10Zm4.5-5.5 2 4m3-5 2 4',
}

export function amenityIcon(amenity: Amenity): SVGSVGElement {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(namespace, 'path')
  path.setAttribute('d', ICON_PATHS[amenity])
  svg.append(path)
  return svg
}
