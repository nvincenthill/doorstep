import { AMENITY_LABELS } from './amenities'
import { amenityIcon } from './amenity-icon'
import { AVOID_LABELS } from './avoid'
import type { AvoidSite } from './avoid-binary'
import {
  COMMUTE_MODE_LABELS,
  MAX_COMMUTE_MINUTES,
  MAX_DRIVE_MINUTES,
  PARK_MINUTES,
  TOO_LONG_MINUTES,
  type CommuteDetail,
  type CommuteLeg,
  type CommuteMode,
} from './commute'
import { element } from './dom'
import { formatDistance, walkMinutes } from './geo'
import type { AmenityDetail, AvoidDetail, Detail } from './hex-detail'
import { MAX_WALK_METERS } from './hex-binary'
import { cellBounds } from './hex-viewport'
import { ALL_MATCH_COLOR, hasFilter, partialColors, type MatchColor, type MatchCounts, type Selection } from './scoring'
import { zillowAddressUrl, zillowUrl } from './zillow'

const numberFormat = new Intl.NumberFormat('en-US')

export function createChips<Value extends string>(
  container: HTMLElement,
  labels: Readonly<Record<Value, string>>,
  values: ReadonlyArray<Value>,
  onToggle: (value: Value) => void,
  icon?: (value: Value) => SVGSVGElement,
): void {
  const chips = values.map((value) => {
    const chip = element('button', {
      className: 'chip',
      text: labels[value],
      attributes: { type: 'button', 'aria-pressed': 'false', 'data-value': value },
    })
    if (icon) chip.prepend(icon(value))
    chip.addEventListener('click', () => onToggle(value))
    return chip
  })
  container.replaceChildren(...chips)
}

export function syncChips(container: HTMLElement, selected: ReadonlyArray<string>): void {
  container.querySelectorAll('.chip').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(selected.includes(chip.getAttribute('data-value') ?? '')))
  })
}

export function renderSlider(
  input: HTMLInputElement,
  output: HTMLElement,
  value: number,
  format: (value: number) => string,
): void {
  const min = Number(input.min)
  const share = (value - min) / (Number(input.max) - min)
  input.style.setProperty('--share', `${share * 100}%`)
  const text = format(value)
  input.setAttribute('aria-valuetext', text)
  output.textContent = text
}

export function summaryHeadline(counts: MatchCounts, selection: Selection, hexAreaKm2: number): string {
  if (!hasFilter(selection)) return 'Select at least one place.'
  if (counts.all === 0) return 'No full matches'
  const area = Math.round(counts.all * hexAreaKm2)
  return area === 0 ? '< 1 km²' : `${numberFormat.format(area)} km²`
}

// The count is an estimate from the hexagon medians, so two significant digits are enough.
export function addressEstimate(addresses: number): string {
  if (addresses === 0) return ''
  if (addresses === 1) return 'About 1 address'
  const digits = Math.max(0, Math.floor(Math.log10(addresses)) - 1)
  const rounded = Math.round(addresses / 10 ** digits) * 10 ** digits
  return `About ${numberFormat.format(rounded)} addresses`
}

export function summaryHint(counts: MatchCounts, selection: Selection): string {
  if (counts.all > 0) return ''
  if (selection.maxCommute !== null) return 'Try a longer commute or fewer filters.'
  if (selection.avoid.length > 0) return 'Try a shorter minimum distance or fewer filters.'
  return selection.amenities.length > 0 ? 'Try a longer walk or fewer amenities.' : ''
}

function swatch(color: MatchColor): HTMLElement {
  const node = element('span', { className: 'swatch' })
  node.style.background = `light-dark(${color.light}, ${color.dark})`
  return node
}

function legendItem(colors: ReadonlyArray<MatchColor>, label: string, count: number): HTMLElement {
  const unit = count === 1 ? 'hexagon' : 'hexagons'
  return element('div', { className: 'legend-item' }, [
    element('span', { className: 'swatch-row' }, colors.map(swatch)),
    element('span', { text: label }),
    element('span', { className: 'legend-count', text: `${numberFormat.format(count)} ${unit}` }),
  ])
}

export function renderSummary(
  headline: HTMLElement,
  hint: HTMLElement,
  legend: HTMLElement,
  counts: MatchCounts,
  selection: Selection,
  hexAreaKm2: number,
  addresses: number,
): void {
  const text = summaryHeadline(counts, selection, hexAreaKm2)
  if (counts.all > 0) {
    headline.replaceChildren('Matching area', element('strong', { text }))
  } else {
    headline.textContent = text
  }
  hint.textContent = summaryHint(counts, selection) || addressEstimate(addresses)
  hint.hidden = !hint.textContent
  legend.hidden = !hasFilter(selection)
  if (legend.hidden) return
  legend.replaceChildren(legendItem([ALL_MATCH_COLOR], 'Full match', counts.all))
  // More than eight amenities share shades of blue. Show each shade only once in the key.
  const partial = [...new Set(partialColors(selection.amenities.length))]
  if (partial.length > 0) legend.append(legendItem(partial, 'Partial match', counts.some))
}

type RowStatus = 'met' | 'missed' | 'too-close' | 'too-long'

const STATUS_LABELS: Record<RowStatus, string> = {
  met: 'Meets distance rule',
  missed: 'Outside radius',
  'too-close': 'Too close',
  'too-long': 'Too long',
}

interface Measurement {
  readonly distance: string
  readonly time?: string
}

function detailRow(
  status: RowStatus,
  label: string,
  place: string | null,
  measurement: Measurement,
  icon?: SVGSVGElement,
): HTMLElement {
  const mark = element('span', {
    className: 'status-icon',
    attributes: { role: 'img', 'aria-label': STATUS_LABELS[status] },
  })
  const row = element('li', { className: `detail-row ${status}` }, [
    icon ? element('span', { className: 'detail-symbol' }, [icon, mark]) : mark,
    element('span', { className: 'detail-amenity', text: label }),
    element('span', { className: 'detail-distance', text: measurement.distance }),
  ])
  if (place) row.append(element('span', { className: 'detail-place', text: place }))
  if (measurement.time) row.append(element('span', { className: 'detail-time', text: measurement.time }))
  return row
}

export function walkMeasurement(detail: AmenityDetail): Measurement {
  if (detail.walkDistance === null) return { distance: `> ${formatDistance(MAX_WALK_METERS)}` }
  return { distance: formatDistance(detail.walkDistance), time: `~${walkMinutes(detail.walkDistance)} min` }
}

// The place names load after the map, so a walk distance with no name yet shows no "None" text.
function placeText(detail: AmenityDetail): string | null {
  if (detail.nearest !== null) return detail.nearest.place.name
  return detail.walkDistance === null ? 'None within a 1.5 km walk' : null
}

export function amenityLabel(detail: AmenityDetail, defaultRadius: number): string {
  const label = AMENITY_LABELS[detail.amenity]
  return detail.radius === defaultRadius ? label : `${label} · up to ${formatDistance(detail.radius)}`
}

function amenityRow(detail: AmenityDetail, defaultRadius: number): HTMLElement {
  const status = detail.withinRadius ? 'met' : 'missed'
  const label = amenityLabel(detail, defaultRadius)
  return detailRow(status, label, placeText(detail), walkMeasurement(detail), amenityIcon(detail.amenity))
}

function avoidDistanceText(site: AvoidSite): string {
  // The data has 50 m steps, so zero means "inside the area or next to it".
  return site.distance === 0 ? '< 50 m' : formatDistance(site.distance)
}

function avoidRow(detail: AvoidDetail): HTMLElement {
  const status = detail.farEnough ? 'met' : 'too-close'
  const label = AVOID_LABELS[detail.type]
  if (detail.site === null) return detailRow(status, label, 'None within 5 km', { distance: '' })
  return detailRow(status, label, detail.site.name, { distance: avoidDistanceText(detail.site) })
}

function detailGroup(title: string, rule: string, matched: number, rows: ReadonlyArray<HTMLElement>): HTMLElement {
  const score = element('span', { className: 'detail-score', text: `${matched}/${rows.length}` })
  if (matched === rows.length) score.classList.add('complete')
  score.style.setProperty('--share', `${(matched / rows.length) * 100}%`)
  const header = element('h2', {
    className: 'detail-header',
    attributes: { 'aria-label': `${title}. ${matched} of ${rows.length} meet the rule. ${rule}.` },
  }, [
    score,
    element('span', { text: title }),
    element('span', { className: 'detail-rule', text: rule }),
  ])
  return element('section', { className: 'detail-group' }, [header, element('ul', { className: 'detail-list' }, rows)])
}

const AMENITY_NOTES: Readonly<Record<Detail['kind'], string>> = {
  hex: 'Distances are the median walk of the addresses in this hexagon. Names show the nearest place in a straight line.',
  address: 'Names show the nearest place in a straight line.',
}

function amenitySection(detail: Detail, radius: number): ReadonlyArray<HTMLElement> {
  if (detail.amenities.length === 0) return []
  const walk = detail.kind === 'hex' ? 'Median walk' : 'Walk'
  const rule = `${walk} up to ${formatDistance(radius)}`
  const rows = detail.amenities.map((amenity) => amenityRow(amenity, radius))
  const group = detailGroup('Amenities', rule, detail.metCount, rows)
  group.append(element('p', { className: 'detail-note', text: AMENITY_NOTES[detail.kind] }))
  return [group]
}

function avoidSection(detail: Detail, radius: number): ReadonlyArray<HTMLElement> {
  if (detail.avoid.length === 0) return []
  const rule = `At least ${formatDistance(radius)} away`
  const farEnough = detail.avoid.length - detail.tooCloseCount
  return [detailGroup('Places to avoid', rule, farEnough, detail.avoid.map(avoidRow))]
}

const COMMUTE_NOTES: Readonly<Record<CommuteMode, string>> = {
  walk: 'The walk starts at the center of the hexagon.',
  drive: 'Average speeds, without heavy traffic or the time to park.',
  transit: 'Average weekday times from 7:00 to 9:00. The wait is half of the time between vehicles.',
  'car-train': `A drive of up to ${MAX_DRIVE_MINUTES} min to BART or Caltrain, ${PARK_MINUTES} min to park, then transit. Used only when it is faster.`,
}

export function legText(leg: CommuteLeg): string {
  const time = `${leg.minutes} min`
  if (leg.kind === 'wait') return `Wait ${time}`
  if (leg.kind === 'ride') return `${leg.line ?? 'Ride'} ${time}`
  return `${leg.kind === 'walk' ? 'Walk' : 'Drive'} ${time}`
}

function commuteSection(commute: CommuteDetail | null): ReadonlyArray<HTMLElement> {
  if (commute === null) return []
  const tooLong = commute.minutes >= TOO_LONG_MINUTES
  const total = tooLong ? `> ${MAX_COMMUTE_MINUTES} min` : `${commute.minutes} min`
  const met = commute.minutes <= commute.maxMinutes
  const row = detailRow(met ? 'met' : 'too-long', COMMUTE_MODE_LABELS[commute.mode], commute.workLabel, { distance: total })
  const group = detailGroup('Commute', `Up to ${commute.maxMinutes} min`, met ? 1 : 0, [row])
  // One leg is the same as the total.
  if (commute.legs.length > 1) {
    const legs = commute.legs.map((leg) => element('li', { text: legText(leg) }))
    group.append(element('ol', { className: 'commute-legs', attributes: { 'aria-label': 'Parts of the commute' } }, legs))
  }
  group.append(element('p', { className: 'detail-note', text: COMMUTE_NOTES[commute.mode] }))
  return [group]
}

function listingLink(text: string, href: string): HTMLElement {
  return element('a', { className: 'listing-link', text, attributes: { href, target: '_blank', rel: 'noreferrer' } })
}

function listingSection(detail: Detail): HTMLElement {
  const bounds = cellBounds(detail.cell)
  const addressLink = detail.kind === 'address' ? [listingLink('View this address', zillowAddressUrl(detail.label))] : []
  return element('section', { className: 'detail-listings' }, [
    element('h2', { text: detail.kind === 'address' ? 'Homes on Zillow' : 'Nearby homes on Zillow' }),
    element('div', { className: 'listing-links' }, [
      ...addressLink,
      listingLink('For rent', zillowUrl(bounds, 'rent')),
      listingLink('For sale', zillowUrl(bounds, 'sale')),
    ]),
  ])
}

function addressHeading(detail: Detail): ReadonlyArray<HTMLElement> {
  if (detail.kind !== 'address') return []
  return [element('h2', { className: 'detail-address', text: detail.label })]
}

export function renderDetail(
  container: HTMLElement,
  detail: Detail | null,
  selection: Selection,
  commute: CommuteDetail | null,
  onClose: () => void,
): void {
  if (detail === null) {
    container.hidden = true
    container.replaceChildren()
    return
  }
  const closeButton = element('button', {
    className: 'close',
    attributes: { type: 'button', 'aria-label': 'Close details' },
  })
  closeButton.addEventListener('click', onClose)
  container.replaceChildren(
    closeButton,
    ...addressHeading(detail),
    ...commuteSection(commute),
    ...amenitySection(detail, selection.radius),
    ...avoidSection(detail, selection.avoidRadius),
    listingSection(detail),
  )
  container.hidden = false
}
