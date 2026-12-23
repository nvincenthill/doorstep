import { AMENITIES, AMENITY_LABELS, isAmenity, type Amenity } from './amenities'
import { element } from './dom'
import { formatDistance, walkMinutes } from './geo'
import type { AmenityDetail, HexDetail } from './hex-detail'
import { ALL_MATCH_COLOR, partialColors, type MatchCounts } from './scoring'

const numberFormat = new Intl.NumberFormat('en-US')

export function createAmenityChips(container: HTMLElement, onToggle: (amenity: Amenity) => void): void {
  const chips = AMENITIES.map((amenity) => {
    const chip = element('button', {
      className: 'chip',
      text: AMENITY_LABELS[amenity],
      attributes: { type: 'button', 'aria-pressed': 'false', 'data-amenity': amenity },
    })
    chip.addEventListener('click', () => onToggle(amenity))
    return chip
  })
  container.replaceChildren(...chips)
}

export function syncAmenityChips(container: HTMLElement, selected: ReadonlyArray<Amenity>): void {
  Array.from(container.children).forEach((chip) => {
    const amenity = chip.getAttribute('data-amenity')
    chip.setAttribute('aria-pressed', String(isAmenity(amenity) && selected.includes(amenity)))
  })
}

export function renderRadius(valueOutput: HTMLElement, walkHint: HTMLElement, radius: number): void {
  valueOutput.textContent = formatDistance(radius)
  walkHint.textContent = `about a ${walkMinutes(radius)} min walk`
}

function summaryHeadline(counts: MatchCounts, selectedCount: number, hexAreaKm2: number): string {
  if (selectedCount === 0) return 'Select at least one amenity.'
  if (counts.all === 0) return 'No area has all of these. Try a larger radius or fewer amenities.'
  const area = Math.round(counts.all * hexAreaKm2)
  return `${numberFormat.format(area)} km² has all ${selectedCount}`
}

function summaryDetail(counts: MatchCounts, selectedCount: number): string {
  if (selectedCount === 0) return ''
  return `${numberFormat.format(counts.all)} hexagons match fully · ${numberFormat.format(counts.some)} partly`
}

export function renderSummary(
  headline: HTMLElement,
  detail: HTMLElement,
  counts: MatchCounts,
  selectedCount: number,
  hexAreaKm2: number,
): void {
  headline.textContent = summaryHeadline(counts, selectedCount, hexAreaKm2)
  detail.textContent = summaryDetail(counts, selectedCount)
}

function swatch(color: string): HTMLElement {
  const node = element('span', { className: 'swatch' })
  node.style.background = color
  return node
}

export function renderLegend(container: HTMLElement, selectedCount: number): void {
  const partial = partialColors(selectedCount)
  const allItem = element('span', { className: 'legend-item' }, [
    swatch(ALL_MATCH_COLOR),
    element('span', { text: selectedCount > 1 ? `All ${selectedCount}` : 'Within radius' }),
  ])
  const partialItem = element('span', { className: 'legend-item' }, [
    element('span', { className: 'swatch-row' }, [...partial].reverse().map(swatch)),
    element('span', { text: 'Some' }),
  ])
  container.replaceChildren(...(partial.length > 0 ? [allItem, partialItem] : [allItem]))
  container.hidden = selectedCount === 0
}

function amenityRow(detail: AmenityDetail): HTMLElement {
  const status = detail.withinRadius ? 'met' : 'missed'
  const placeText = detail.nearest?.place.name ?? 'None in the Bay Area data'
  const distanceText =
    detail.nearest === null
      ? ''
      : `${formatDistance(detail.nearest.distance)} · ${walkMinutes(detail.nearest.distance)} min`
  return element('li', { className: `detail-row ${status}` }, [
    element('span', { className: 'status-icon', text: detail.withinRadius ? '✓' : '✕', attributes: { 'aria-label': status } }),
    element('span', { className: 'detail-text' }, [
      element('span', { className: 'detail-amenity', text: AMENITY_LABELS[detail.amenity] }),
      element('span', { className: 'detail-place', text: placeText }),
    ]),
    element('span', { className: 'detail-distance', text: distanceText }),
  ])
}

export function renderDetail(
  container: HTMLElement,
  detail: HexDetail | null,
  radius: number,
  onClose: () => void,
): void {
  if (detail === null || detail.amenities.length === 0) {
    container.hidden = true
    container.replaceChildren()
    return
  }
  const closeButton = element('button', {
    className: 'close',
    text: '×',
    attributes: { type: 'button', 'aria-label': 'Close details' },
  })
  closeButton.addEventListener('click', onClose)
  container.replaceChildren(
    element('div', { className: 'detail-header' }, [
      element('h2', { text: `${detail.metCount} of ${detail.amenities.length} within ${formatDistance(radius)}` }),
      closeButton,
    ]),
    element('p', { className: 'muted', text: 'Nearest of each, from the center of this hexagon.' }),
    element('ul', { className: 'detail-list' }, detail.amenities.map(amenityRow)),
  )
  container.hidden = false
}
