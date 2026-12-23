import type { Amenity } from './amenities'

const ICON_PATHS: Readonly<Record<Amenity, string>> = {
  grocery: 'M3 9h18l-2.5 11h-13L3 9Zm-1 0h20M6 9l4-6m8 6-4-6m-5 10 .5 3m5.5-3-.5 3',
  gym: 'M7 7v10H4V7h3Zm13 0v10h-3V7h3ZM2 10v4m20-4v4M7 12h10M7 5v14M17 5v14',
  coffee: 'M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V8Zm14 1h2a3 3 0 1 1 0 6h-2M3 21h15M7 3v2m4-2v2m4-2v2',
  park: 'M12 2 6 10h3l-5 7h16l-5-7h3L12 2Zm0 15v5m-4 0h8',
  pharmacy: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z',
  school: 'm2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7',
  transit: 'M5 6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3V6Zm0 5h14M12 4v7m-4 4h.6m6.8 0h.6m-7 3-3 4m9-4 3 4',
  library: 'M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2Zm0 0v14',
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
