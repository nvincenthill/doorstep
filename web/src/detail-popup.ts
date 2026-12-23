import { Popup, type Map as MapLibreMap } from 'maplibre-gl'

import { hexCenter } from './hex-features'

const EDGE_MARGIN = 16
// The sidebar covers the left part of the map: 16 px of margin and 340 px of width.
const SIDEBAR_RIGHT_EDGE = 356
const POPUP_WIDTH = 320

// MapLibre puts the popup fully to one side only when the hexagon is less than half
// a popup from the edge. Thus the free area must be 1.5 popups wide.
export const POPUP_MIN_WIDTH = SIDEBAR_RIGHT_EDGE + EDGE_MARGIN + POPUP_WIDTH * 1.5 + EDGE_MARGIN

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

export function showDetailPopup(map: MapLibreMap, popup: Popup, detail: HTMLElement, cell: string): void {
  // To set the content again on each slider step would reset its scroll position.
  if (popup.getElement()?.contains(detail) !== true) popup.setDOMContent(detail)
  popup.setLngLat(hexCenter(cell))
  if (!popup.isOpen()) popup.addTo(map)
}

export function bottomOverflow(popupBottom: number, mapBottom: number): number {
  return Math.max(0, popupBottom + EDGE_MARGIN - mapBottom)
}

// MapLibre selects the side of the popup, but on a short screen neither the top nor the bottom has space.
export function panPopupIntoView(map: MapLibreMap, popup: Popup): void {
  const popupBottom = popup.getElement().getBoundingClientRect().bottom
  const overflow = bottomOverflow(popupBottom, map.getContainer().getBoundingClientRect().bottom)
  if (overflow > 0) map.panBy([0, overflow])
}
