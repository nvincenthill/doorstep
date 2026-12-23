import { AMENITY_LABELS, type Amenity } from './amenities'
import { amenityIcon } from './amenity-icon'
import { element } from './dom'
import { formatDistance, walkMinutes } from './geo'
import { renderSlider } from './panel'
import { radiusFor, type Selection } from './scoring'

export interface AmenityLimit {
  readonly text: string
  readonly isOwn: boolean
}

export function amenityLimit(selection: Selection, amenity: Amenity): AmenityLimit {
  return {
    text: formatDistance(radiusFor(selection, amenity)),
    isOwn: selection.radiusOverrides[amenity] !== undefined,
  }
}

// The rows are built again only when this changes. A slider that the person
// drags must stay the same element, or the drag stops.
export function amenityListKey(amenities: ReadonlyArray<Amenity>, open: Amenity | null): string {
  return `${amenities.join(',')}|${open ?? ''}`
}

// With an own limit on some rows, the default slider applies only to the other rows.
export function defaultWalkHint(selection: Selection): string {
  const minutes = walkMinutes(selection.radius)
  const hasOwnLimit = selection.amenities.some((amenity) => selection.radiusOverrides[amenity] !== undefined)
  return hasOwnLimit ? `The others · about ${minutes} min` : `About ${minutes} min`
}

export interface AmenityListHandlers {
  onToggleOpen(amenity: Amenity): void
  onRadius(amenity: Amenity, radius: number): void
  onReset(amenity: Amenity): void
  onRemove(amenity: Amenity): void
}

export interface SliderRange {
  readonly min: string
  readonly max: string
  readonly step: string
}

function limitPanel(amenity: Amenity, range: SliderRange, handlers: AmenityListHandlers): HTMLElement {
  const sliderId = `limit-${amenity}`
  const slider = element('input', {
    className: 'row-slider',
    attributes: { id: sliderId, type: 'range', ...range, 'aria-label': `Walk limit for ${AMENITY_LABELS[amenity]}` },
  })
  slider.addEventListener('input', () => handlers.onRadius(amenity, Number(slider.value)))
  const reset = element('button', { className: 'text-button row-reset', text: 'Use default', attributes: { type: 'button' } })
  reset.addEventListener('click', () => handlers.onReset(amenity))
  const label = element('label', { className: 'radius-label', attributes: { for: sliderId } }, [
    element('span', {}, [document.createTextNode('Walk up to '), element('output', { className: 'row-output' })]),
  ])
  return element('div', { className: 'row-limit' }, [element('div', { className: 'row-limit-head' }, [label, reset]), slider])
}

function amenityRow(amenity: Amenity, isOpen: boolean, range: SliderRange, handlers: AmenityListHandlers): HTMLElement {
  const name = AMENITY_LABELS[amenity]
  const main = element(
    'button',
    {
      className: 'row-main',
      attributes: { type: 'button', 'aria-expanded': String(isOpen), title: `Set the walk limit for ${name}` },
    },
    [
      amenityIcon(amenity),
      element('span', { className: 'row-name', text: name }),
      element('span', { className: 'row-limit-text' }),
    ],
  )
  main.addEventListener('click', () => handlers.onToggleOpen(amenity))
  const remove = element('button', { className: 'row-remove', attributes: { type: 'button', 'aria-label': `Remove ${name}` } })
  remove.addEventListener('click', () => handlers.onRemove(amenity))
  const row = element('li', { className: 'amenity-row', attributes: { 'data-amenity': amenity } }, [main, remove])
  if (isOpen) row.append(limitPanel(amenity, range, handlers))
  return row
}

function syncRow(row: Element, selection: Selection): void {
  const amenity = selection.amenities.find((item) => item === row.getAttribute('data-amenity'))
  if (amenity === undefined) return
  const limit = amenityLimit(selection, amenity)
  const limitText = row.querySelector('.row-limit-text')
  if (limitText !== null) limitText.textContent = limit.text
  row.classList.toggle('own-limit', limit.isOwn)
  const slider = row.querySelector('.row-slider')
  const output = row.querySelector('.row-output')
  if (slider instanceof HTMLInputElement && output instanceof HTMLElement) {
    slider.value = String(radiusFor(selection, amenity))
    renderSlider(slider, output, radiusFor(selection, amenity), formatDistance)
  }
  const reset = row.querySelector('.row-reset')
  if (reset instanceof HTMLElement) {
    if (reset === document.activeElement && !limit.isOwn && slider instanceof HTMLInputElement) slider.focus()
    reset.hidden = !limit.isOwn
  }
}

export function renderAmenityList(
  container: HTMLElement,
  selection: Selection,
  open: Amenity | null,
  range: SliderRange,
  handlers: AmenityListHandlers,
): void {
  const key = amenityListKey(selection.amenities, open)
  if (container.dataset.key !== key) {
    container.dataset.key = key
    container.replaceChildren(
      ...selection.amenities.map((amenity) => amenityRow(amenity, amenity === open, range, handlers)),
    )
  }
  Array.from(container.children).forEach((row) => syncRow(row, selection))
}
