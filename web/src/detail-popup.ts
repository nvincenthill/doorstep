import { Popup, type Map as MapLibreMap } from 'maplibre-gl'

import type { LonLat } from './hex-detail'

const EDGE_MARGIN = 16
// The sidebar covers the left part of the map: 16 px of margin and 340 px of width.
const SIDEBAR_RIGHT_EDGE = 356
const POPUP_WIDTH = 320

// MapLibre puts the popup fully to one side only when the hexagon is less than half
// a popup from the edge. Thus the free area must be 1.5 popups wide.
export const POPUP_MIN_WIDTH = SIDEBAR_RIGHT_EDGE + EDGE_MARGIN + POPUP_WIDTH * 1.5 + EDGE_MARGIN

// Center a search result in the space above the phone sheet or to the right of the sidebar.
export function searchOffset(panel: Pick<DOMRectReadOnly, 'left' | 'right' | 'height'>): [number, number] {
  return panel.left === 0 ? [0, -panel.height / 2] : [panel.right / 2, 0]
}

export function createDetailPopup(): Popup {
  return new Popup({
    closeButton: false,
    closeOnClick: false,
    focusAfterOpen: false,
    className: 'detail-popup',
    maxWidth: `${POPUP_WIDTH}px`,
    offset: 6,
    padding: { top: EDGE_MARGIN, right: EDGE_MARGIN, bottom: EDGE_MARGIN, left: SIDEBAR_RIGHT_EDGE + EDGE_MARGIN },
  })
}

export function showDetailPopup(map: MapLibreMap, popup: Popup, detail: HTMLElement, position: LonLat): void {
  // To set the content again on each slider step would reset its scroll position.
  if (popup.getElement()?.contains(detail) !== true) popup.setDOMContent(detail)
  popup.setLngLat(position)
  if (!popup.isOpen()) popup.addTo(map)
}

type VerticalBounds = Pick<DOMRectReadOnly, 'top' | 'bottom'>

export function verticalOverflow(popup: VerticalBounds, map: VerticalBounds): number {
  if (popup.top < map.top + EDGE_MARGIN) return popup.top - map.top - EDGE_MARGIN
  // Leave the map credit visible below the last row of links.
  const creditHeight = 24
  return Math.max(0, popup.bottom + EDGE_MARGIN + creditHeight - map.bottom)
}

// MapLibre selects the side of the popup, but on a short screen neither the top nor the bottom has space.
export function panPopupIntoView(map: MapLibreMap, popup: Popup): void {
  // A pan during the flight to an address would cancel the zoom.
  if (map.isMoving()) {
    map.once('moveend', () => {
      if (popup.isOpen()) panPopupIntoView(map, popup)
    })
    return
  }
  const overflow = verticalOverflow(popup.getElement().getBoundingClientRect(), map.getContainer().getBoundingClientRect())
  if (overflow !== 0) map.panBy([0, overflow])
}
