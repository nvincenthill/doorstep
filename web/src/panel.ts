import { AMENITY_LABELS } from './amenities'
import { AVOID_LABELS } from './avoid'
import type { AvoidSite } from './avoid-binary'
import { element } from './dom'
import { formatDistance, walkMinutes } from './geo'
import type { AmenityDetail, AvoidDetail, HexDetail } from './hex-detail'
import { MAX_WALK_METERS } from './hex-binary'
import { cellBounds } from './hex-viewport'
import { ALL_MATCH_COLOR, partialColors, type MatchCounts, type Selection } from './scoring'
import { zillowUrl } from './zillow'

const numberFormat = new Intl.NumberFormat('en-US')

export function createChips<Value extends string>(
  container: HTMLElement,
  labels: Readonly<Record<Value, string>>,
  values: ReadonlyArray<Value>,
  onToggle: (value: Value) => void,
): void {
  const chips = values.map((value) => {
    const chip = element('button', {
      className: 'chip',
      text: labels[value],
      attributes: { type: 'button', 'aria-pressed': 'false', 'data-value': value },
    })
    chip.addEventListener('click', () => onToggle(value))
    return chip
  })
  container.replaceChildren(...chips)
}

export function syncChips(container: HTMLElement, selected: ReadonlyArray<string>): void {
  Array.from(container.children).forEach((chip) => {
    chip.setAttribute('aria-pressed', String(selected.includes(chip.getAttribute('data-value') ?? '')))
  })
}

export function renderRadius(valueOutput: HTMLElement, walkHint: HTMLElement, radius: number): void {
  valueOutput.textContent = formatDistance(radius)
  walkHint.textContent = `about a ${walkMinutes(radius)} min walk`
}

export function renderAvoidRadius(group: HTMLElement, valueOutput: HTMLElement, selection: Selection): void {
  // With no avoid type selected, the slider does nothing, so do not show it.
  group.hidden = selection.avoid.length === 0
  valueOutput.textContent = formatDistance(selection.avoidRadius)
}

export function summaryHeadline(counts: MatchCounts, selection: Selection, hexAreaKm2: number): string {
  const wanted = selection.amenities.length
  const avoided = selection.avoid.length
  if (wanted === 0 && avoided === 0) return 'Select at least one place.'
  if (counts.all === 0 && avoided > 0) return 'No area passes. Try a shorter distance to avoid, or fewer places.'
  if (counts.all === 0) return 'No area has all of these. Try a larger radius or fewer amenities.'
  const area = `${numberFormat.format(Math.round(counts.all * hexAreaKm2))} km²`
  if (wanted === 0) return `${area} is far enough away`
  if (avoided === 0) return `${area} has all ${wanted}`
  return `${area} has all ${wanted} and avoids ${avoided}`
}

function summaryDetail(counts: MatchCounts, selection: Selection): string {
  const full = `${numberFormat.format(counts.all)} hexagons match fully`
  if (selection.amenities.length > 0) return `${full} · ${numberFormat.format(counts.some)} partly`
  return selection.avoid.length > 0 ? full : ''
}

export function renderSummary(
  headline: HTMLElement,
  detail: HTMLElement,
  counts: MatchCounts,
  selection: Selection,
  hexAreaKm2: number,
): void {
  headline.textContent = summaryHeadline(counts, selection, hexAreaKm2)
  detail.textContent = summaryDetail(counts, selection)
}

function swatch(color: string): HTMLElement {
  const node = element('span', { className: 'swatch' })
  node.style.background = color
  return node
}

function fullMatchLabel(selectedCount: number): string {
  if (selectedCount === 0) return 'Far enough away'
  return selectedCount === 1 ? 'Within radius' : `All ${selectedCount}`
}

export function renderLegend(container: HTMLElement, selection: Selection): void {
  const selectedCount = selection.amenities.length
  const partial = partialColors(selectedCount)
  const allItem = element('span', { className: 'legend-item' }, [
    swatch(ALL_MATCH_COLOR),
    element('span', { text: fullMatchLabel(selectedCount) }),
  ])
  const partialItem = element('span', { className: 'legend-item' }, [
    element('span', { className: 'swatch-row' }, [...partial].reverse().map(swatch)),
    element('span', { text: 'Some' }),
  ])
  container.replaceChildren(...(partial.length > 0 ? [allItem, partialItem] : [allItem]))
  container.hidden = selectedCount === 0 && selection.avoid.length === 0
}

type RowStatus = 'met' | 'missed' | 'too-close'

function detailRow(status: RowStatus, label: string, placeText: string, distanceText: string): HTMLElement {
  return element('li', { className: `detail-row ${status}` }, [
    element('span', {
      className: 'status-icon',
      text: status === 'met' ? '✓' : '✕',
      attributes: { role: 'img', 'aria-label': status },
    }),
    element('span', { className: 'detail-text' }, [
      element('span', { className: 'detail-amenity', text: label }),
      element('span', { className: 'detail-place', text: placeText }),
    ]),
    element('span', { className: 'detail-distance', text: distanceText }),
  ])
}

function avoidSection(detail: HexDetail, avoidRadius: number): ReadonlyArray<HTMLElement> {
  if (detail.avoid.length === 0) return []
  const text =
    detail.tooCloseCount === 0
      ? `Nothing to avoid within ${formatDistance(avoidRadius)}`
      : `${detail.tooCloseCount} of ${detail.avoid.length} to avoid closer than ${formatDistance(avoidRadius)}`
  return [
    element('h3', { className: 'detail-subheading', text }),
    element('ul', { className: 'detail-list' }, detail.avoid.map(avoidRow)),
  ]
}

function walkText(detail: AmenityDetail): string {
  if (detail.nearest === null) return ''
  if (detail.walkDistance === null) return `over ${formatDistance(MAX_WALK_METERS)} walk`
  return `${formatDistance(detail.walkDistance)} walk · ${walkMinutes(detail.walkDistance)} min`
}

function amenityRow(detail: AmenityDetail): HTMLElement {
  const status = detail.withinRadius ? 'met' : 'missed'
  const placeText = detail.nearest?.place.name ?? 'None in the Bay Area data'
  return detailRow(status, AMENITY_LABELS[detail.amenity], placeText, walkText(detail))
}

function avoidDistanceText(site: AvoidSite): string {
  // The data has 50 m steps, so zero means "inside the area or next to it".
  return site.distance === 0 ? 'under 50 m' : formatDistance(site.distance)
}

function avoidRow(detail: AvoidDetail): HTMLElement {
  const status = detail.farEnough ? 'met' : 'too-close'
  const label = AVOID_LABELS[detail.type]
  if (detail.site === null) return detailRow(status, label, 'None within 5 km', '')
  return detailRow(status, label, detail.site.name ?? 'No name in the data', avoidDistanceText(detail.site))
}

function nearestSection(detail: HexDetail, avoidRadius: number): ReadonlyArray<HTMLElement> {
  if (detail.amenities.length + detail.avoid.length === 0) return []
  return [
    element('p', { className: 'muted', text: 'Walk distances are the median of the addresses in this hexagon.' }),
    element('ul', { className: 'detail-list' }, detail.amenities.map(amenityRow)),
    ...avoidSection(detail, avoidRadius),
  ]
}

function listingLink(text: string, href: string): HTMLElement {
  return element('a', { className: 'listing-link', text, attributes: { href, target: '_blank', rel: 'noreferrer' } })
}

function listingSection(cell: string): ReadonlyArray<HTMLElement> {
  const bounds = cellBounds(cell)
  return [
    element('h3', { className: 'detail-subheading', text: 'Homes near this hexagon on Zillow' }),
    element('div', { className: 'listing-links' }, [
      listingLink('For rent', zillowUrl(bounds, 'rent')),
      listingLink('For sale', zillowUrl(bounds, 'sale')),
    ]),
  ]
}

export function renderDetail(
  container: HTMLElement,
  detail: HexDetail | null,
  selection: Selection,
  onClose: () => void,
): void {
  if (detail === null) {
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
  const heading =
    detail.amenities.length === 0
      ? 'This hexagon'
      : `${detail.metCount} of ${detail.amenities.length} within ${formatDistance(selection.radius)}`
  container.replaceChildren(
    element('div', { className: 'detail-header' }, [
      element('h2', { text: heading }),
      closeButton,
    ]),
    ...nearestSection(detail, selection.avoidRadius),
    ...listingSection(detail.cell),
  )
  container.hidden = false
}
