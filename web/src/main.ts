import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { getHexagonAreaAvg } from 'h3-js'
import type { Map as MapLibreMap, Marker, Popup } from 'maplibre-gl'

import {
  addressLabel,
  decodeAddressChunk,
  parseAddressIndex,
  parseAddressText,
  type AddressChunkInfo,
  type AddressIndex,
} from './address-binary'
import { startAddressBox, type AddressSource, type FoundAddress } from './address-box'
import { addressFeatureCollection } from './address-features'
import { chunksInBounds, createChunkCache, type ChunkCache, type LoadedChunk } from './address-loader'
import { parseStreetIndex, type StreetEntry } from './address-search'
import { AMENITY_GROUPS, AMENITY_LABELS, DEFAULT_AMENITIES, type Amenity } from './amenities'
import { amenityIcon } from './amenity-icon'
import { defaultWalkHint, renderAmenityList, type AmenityListHandlers, type SliderRange } from './amenity-list'
import { AVOID_LABELS, AVOID_TYPES } from './avoid'
import { decodeAvoidTable, parseAvoidMeta } from './avoid-binary'
import {
  COMMUTE_MODE_HINTS,
  COMMUTE_MODE_LABELS,
  COMMUTE_MODES,
  TOO_LONG_MINUTES,
  type CommuteDetail,
  type CommuteLeg,
  type CommuteMode,
  type CommuteTimes,
  type Workplace,
} from './commute'
import { createCommuteClient, startCommuteWorker } from './commute-client'
import type { CommuteSpot } from './commute-engine'
import { fetchBytes, fetchJson, parsePlacesFile } from './data'
import { createDetailPopup, panPopupIntoView, POPUP_MIN_WIDTH, searchOffset, showDetailPopup } from './detail-popup'
import { element, requireElement } from './dom'
import { formatDistance } from './geo'
import { decodeAddressCounts, decodeHexes, gunzipIfNeeded, parseHexMeta } from './hex-binary'
import { commuteSpot, describeAddress, describeHex, type Detail, type HexGrid } from './hex-detail'
import { allIndexes, hexFeatureCollection } from './hex-features'
import { computeCenters, indexesInBounds, padBounds, shouldReloadDetail, type Bounds, type HexCenters } from './hex-viewport'
import {
  addHexLayers,
  ADDRESS_ZOOM,
  createMap,
  createWorkMarker,
  DETAIL_ZOOM,
  flyToPosition,
  onMapClick,
  setAddresses,
  setDetailHexes,
  setMatchColor,
  setOverviewHexes,
  setSelectedAddress,
  setSelectedCell,
  setWorkMarker,
  viewBounds,
} from './map'
import { groupPlacesByAmenity, type PlacesByAmenity } from './nearest'
import { createChips, renderDetail, renderSlider, renderSummary, syncChips } from './panel'
import { fillColorExpression, hasFilter, summarize, type Selection } from './scoring'
import { commitDefaultRadius, selectAmenity, selectAvoidType, setAmenityRadius } from './selection'
import { startShare } from './share'
import { selectionFromHash, selectionToHash, type UrlLimits } from './url-state'

type Selected =
  | { readonly kind: 'hex'; readonly cell: string }
  | { readonly kind: 'address'; readonly chunk: string; readonly index: number }

interface CommuteState {
  readonly workplace: Workplace | null
  readonly mode: CommuteMode
  readonly maxMinutes: number
  // Null without a work address, or before the first result.
  readonly times: CommuteTimes | null
  readonly message: string
}

interface SelectedLegs {
  readonly spot: CommuteSpot
  readonly legs: ReadonlyArray<CommuteLeg>
}

interface AppState {
  readonly selection: Selection
  readonly commute: CommuteState
  readonly selectedLegs: SelectedLegs | null
  readonly selected: Selected | null
  // Empty until the names load after the first paint.
  readonly places: PlacesByAmenity
  // The amenity row that shows its own walk slider.
  readonly openAmenity: Amenity | null
}

interface AppData {
  readonly overview: HexGrid
  readonly detail: HexGrid
  readonly detailCenters: HexCenters
  readonly addressIndex: AddressIndex
  readonly addressCounts: Uint16Array
}

interface AppContext extends AppData {
  readonly map: MapLibreMap
  readonly detailPopup: Popup
  readonly workMarker: Marker
  readonly hexAreaKm2: number
  readonly addressChunks: ChunkCache
}

// Load the detail hexes a little before they show, and for a margin around the
// view, so a small pan does not need a reload.
const DETAIL_PREFETCH_ZOOM = DETAIL_ZOOM - 0.5
const DETAIL_VIEW_PADDING = 0.5
// A guard for very large screens: past this, keep the old detail data.
const MAX_DETAIL_HEXES = 60_000
const ADDRESS_PREFETCH_ZOOM = ADDRESS_ZOOM - 0.5
// About 12 chunks of a dense city, or 100 MB of decoded addresses at most.
const MAX_CACHED_CHUNKS = 12

const DEFAULT_COMMUTE_MODE: CommuteMode = 'transit'
const COMMUTE_PENDING = 'Finding the commute times…'

const popupLayout = window.matchMedia(`(min-width: ${POPUP_MIN_WIDTH}px)`)

const ui = {
  panel: requireElement('panel', HTMLElement),
  amenityRows: requireElement('amenity-rows', HTMLUListElement),
  amenityCount: requireElement('amenity-count', HTMLSpanElement),
  amenityEmpty: requireElement('amenity-empty', HTMLParagraphElement),
  addAmenity: requireElement('add-amenity', HTMLButtonElement),
  picker: requireElement('amenity-picker', HTMLDialogElement),
  pickerGroups: requireElement('picker-groups', HTMLDivElement),
  pickerCount: requireElement('picker-count', HTMLSpanElement),
  infoButton: requireElement('info-button', HTMLButtonElement),
  infoDialog: requireElement('info-dialog', HTMLDialogElement),
  share: {
    button: requireElement('share-button', HTMLButtonElement),
    address: requireElement('share-address', HTMLInputElement),
    copy: requireElement('share-copy', HTMLButtonElement),
    device: requireElement('share-device', HTMLButtonElement),
    links: requireElement('share-links', HTMLDivElement),
    status: requireElement('share-status', HTMLParagraphElement),
  },
  shareDialog: requireElement('share-dialog', HTMLDialogElement),
  tipButton: requireElement('tip-button', HTMLButtonElement),
  tipDialog: requireElement('tip-dialog', HTMLDialogElement),
  avoidSection: requireElement('avoid-section', HTMLDetailsElement),
  resultsToggle: requireElement('results-toggle', HTMLButtonElement),
  results: requireElement('map-results', HTMLElement),
  summaryTip: requireElement('summary-tip', HTMLParagraphElement),
  radiusGroup: requireElement('radius-group', HTMLDivElement),
  radius: requireElement('radius', HTMLInputElement),
  radiusValue: requireElement('radius-value', HTMLOutputElement),
  walkHint: requireElement('walk-hint', HTMLSpanElement),
  avoidChips: requireElement('avoid-chips', HTMLDivElement),
  avoidCount: requireElement('avoid-count', HTMLSpanElement),
  avoidRadiusGroup: requireElement('avoid-radius-group', HTMLDivElement),
  avoidRadius: requireElement('avoid-radius', HTMLInputElement),
  avoidRadiusValue: requireElement('avoid-radius-value', HTMLOutputElement),
  summaryHeadline: requireElement('summary-headline', HTMLParagraphElement),
  summaryDetail: requireElement('summary-detail', HTMLParagraphElement),
  legend: requireElement('legend', HTMLDivElement),
  detailSlot: requireElement('detail-slot', HTMLDivElement),
  detail: requireElement('detail', HTMLElement),
  release: requireElement('release', HTMLSpanElement),
  status: requireElement('status', HTMLDivElement),
  search: {
    form: requireElement('search-form', HTMLFormElement),
    input: requireElement('address-search', HTMLInputElement),
    suggestions: requireElement('address-suggestions', HTMLDataListElement),
    status: requireElement('search-status', HTMLParagraphElement),
  },
  work: {
    form: requireElement('work-form', HTMLFormElement),
    input: requireElement('work-address', HTMLInputElement),
    suggestions: requireElement('work-suggestions', HTMLDataListElement),
    status: requireElement('work-status', HTMLParagraphElement),
  },
  commuteState: requireElement('commute-state', HTMLSpanElement),
  commuteOptions: requireElement('commute-options', HTMLDivElement),
  commuteModes: requireElement('commute-modes', HTMLDivElement),
  commuteMax: requireElement('commute-max', HTMLInputElement),
  commuteMaxValue: requireElement('commute-max-value', HTMLOutputElement),
  commuteHint: requireElement('commute-hint', HTMLSpanElement),
  commuteStatus: requireElement('commute-status', HTMLParagraphElement),
}

function placeDetail(context: AppContext, detail: Detail | null): void {
  if (detail !== null && popupLayout.matches) {
    showDetailPopup(context.map, context.detailPopup, ui.detail, detail.position)
    // A new filter can add rows while the popup stays open.
    panPopupIntoView(context.map, context.detailPopup)
    return
  }
  context.detailPopup.remove()
  if (ui.detail.parentElement !== ui.detailSlot) ui.detailSlot.append(ui.detail)
}

function revealDetail(context: AppContext): void {
  if (context.detailPopup.isOpen()) {
    ui.detail.parentElement?.scrollTo(0, 0)
    return
  }
  // A second address can replace a long detail that the person scrolled to the end.
  ui.detail.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

function describeSelected(context: AppContext, state: AppState): Detail | null {
  const { selected, selection, places } = state
  if (selected === null) return null
  if (selected.kind === 'hex') {
    return describeHex(selected.cell, [context.detail, context.overview], selection, places)
  }
  // The chunk of a selected dot is on the map, so it is in the cache.
  const loaded = context.addressChunks.peek(selected.chunk)
  if (loaded === undefined) return null
  const label = addressLabel(loaded.text, selected.index)
  return describeAddress(loaded.chunk, selected.index, label, context.detail, selection, places)
}

function selectedSpot(context: AppContext, detail: Detail | null): CommuteSpot | null {
  return detail === null ? null : commuteSpot(detail, context.detail, context.overview)
}

function isSameSpot(a: CommuteSpot, b: CommuteSpot): boolean {
  return a.grid === b.grid && a.index === b.index
}

function describeCommute(state: AppState, spot: CommuteSpot | null): CommuteDetail | null {
  const { workplace, mode, maxMinutes, times } = state.commute
  if (workplace === null || times === null || spot === null) return null
  const known = state.selectedLegs
  return {
    mode,
    workLabel: workplace.label,
    maxMinutes,
    minutes: times[spot.grid][spot.index] ?? TOO_LONG_MINUTES,
    legs: known !== null && isSameSpot(known.spot, spot) ? known.legs : [],
  }
}

function formatMinutes(minutes: number): string {
  return `${minutes} min`
}

function renderCommute(commute: CommuteState): void {
  ui.commuteState.textContent =
    commute.workplace === null ? '' : `${COMMUTE_MODE_LABELS[commute.mode]} · ${formatMinutes(commute.maxMinutes)}`
  if (commute.workplace !== null && commute.times === null) {
    ui.commuteState.textContent = commute.message === COMMUTE_PENDING ? 'Please wait…' : 'Unavailable'
  }
  ui.commuteOptions.hidden = commute.workplace === null
  renderSlider(ui.commuteMax, ui.commuteMaxValue, commute.maxMinutes, formatMinutes)
  ui.commuteHint.textContent = COMMUTE_MODE_HINTS[commute.mode]
  ui.commuteStatus.textContent = commute.message
  ui.commuteStatus.hidden = commute.message === ''
}

function renderFilters(state: AppState, rowHandlers: AmenityListHandlers): void {
  const { selection } = state
  const active = ui.amenityRows.querySelector('.amenity-row:focus-within')
  const index = active === null ? -1 : Array.from(ui.amenityRows.children).indexOf(active)
  renderAmenityList(ui.amenityRows, selection, state.openAmenity, sliderRange(ui.radius), rowHandlers)
  // A change to the open row or the list replaces the buttons. Keep the keyboard in the same place.
  if (active && !active.isConnected) {
    const row = ui.amenityRows.children[Math.min(index, selection.amenities.length - 1)]
    const control = row?.querySelector<HTMLElement>('.row-slider') ?? row?.querySelector<HTMLElement>('.row-main')
    const next = control ?? ui.addAmenity
    next.focus()
  }
  ui.amenityEmpty.hidden = selection.amenities.length > 0
  ui.radiusGroup.hidden = selection.amenities.length === 0
  ui.radius.value = String(selection.radius)
  renderSlider(ui.radius, ui.radiusValue, selection.radius, formatDistance)
  ui.walkHint.textContent = defaultWalkHint(selection)
  syncChips(ui.pickerGroups, selection.amenities)
  ui.pickerCount.textContent = `${selection.amenities.length} selected`
  ui.amenityCount.textContent = selection.amenities.length === 0 ? '' : `(${selection.amenities.length})`
  syncChips(ui.avoidChips, selection.avoid)
  ui.avoidCount.textContent =
    selection.avoid.length === 0 ? '' : `${selection.avoid.length} selected · ${formatDistance(selection.avoidRadius)}`
  ui.avoidRadiusGroup.hidden = selection.avoid.length === 0
  ui.avoidRadius.value = String(selection.avoidRadius)
  renderSlider(ui.avoidRadius, ui.avoidRadiusValue, selection.avoidRadius, formatDistance)
  renderCommute(state.commute)
  writeHash(selection)
}

// replaceState, not pushState: each slider step would otherwise add a step to the back button.
function writeHash(selection: Selection): void {
  const hash = `#${selectionToHash(selection)}`
  if (window.location.hash !== hash) window.history.replaceState(null, '', hash)
}

function rangeOf(input: HTMLInputElement): UrlLimits['radius'] {
  return { min: Number(input.min), max: Number(input.max), step: Number(input.step) }
}

function readSelection(hash: string): Selection {
  const fallback = {
    amenities: DEFAULT_AMENITIES,
    radius: Number(ui.radius.defaultValue),
    radiusOverrides: {},
    avoid: [],
    avoidRadius: Number(ui.avoidRadius.defaultValue),
  }
  const limits = { radius: rangeOf(ui.radius), avoidRadius: rangeOf(ui.avoidRadius) }
  return { ...selectionFromHash(hash, fallback, limits), maxCommute: null }
}

function sliderRange(input: HTMLInputElement): SliderRange {
  return { min: input.min, max: input.max, step: input.step }
}

function renderResults(context: AppContext, state: AppState): void {
  // Skip the count across all hexagons while the results are hidden.
  if (ui.results.hidden) return
  const { selection } = state
  ui.summaryTip.hidden = state.selected !== null || !hasFilter(selection)
  const { counts, addresses } = summarize(
    context.detail.hexes,
    context.detail.avoid,
    selection,
    context.addressCounts,
    state.commute.times?.detail ?? null,
  )
  renderSummary(ui.summaryHeadline, ui.summaryDetail, ui.legend, counts, selection, context.hexAreaKm2, addresses)
}

function render(context: AppContext, state: AppState, onClose: () => void, rowHandlers: AmenityListHandlers): CommuteSpot | null {
  const { selection } = state
  setMatchColor(context.map, fillColorExpression(selection))
  const detail = describeSelected(context, state)
  setSelectedCell(context.map, detail?.kind === 'hex' ? detail.cell : null)
  setSelectedAddress(context.map, detail?.kind === 'address' ? detail.position : null)
  renderFilters(state, rowHandlers)
  renderResults(context, state)
  const spot = selectedSpot(context, detail)
  renderDetail(ui.detail, detail, selection, describeCommute(state, spot), onClose)
  placeDetail(context, detail)
  return spot
}

function createModeSwitch(onSelect: (mode: CommuteMode) => void): void {
  const options = COMMUTE_MODES.map((mode) => {
    const input = element('input', { attributes: { type: 'radio', name: 'commute-mode', value: mode } })
    input.checked = mode === DEFAULT_COMMUTE_MODE
    input.addEventListener('change', () => onSelect(mode))
    return element('label', {}, [input, document.createTextNode(COMMUTE_MODE_LABELS[mode])])
  })
  ui.commuteModes.replaceChildren(...options)
}

function createPicker(onToggle: (amenity: Amenity) => void): void {
  const groups = AMENITY_GROUPS.map((group) => {
    const chips = element('div', { className: 'chips picker-chips', attributes: { role: 'group', 'aria-label': group.title } })
    createChips(chips, AMENITY_LABELS, group.amenities, onToggle, amenityIcon)
    return element('section', { className: 'picker-group' }, [element('h3', { text: group.title }), chips])
  })
  ui.pickerGroups.replaceChildren(...groups)
}

// A native dialog keeps the focus inside and closes on Escape.
function startDialog(dialog: HTMLDialogElement, opener: HTMLButtonElement): void {
  opener.addEventListener('click', () => dialog.showModal())
  dialog.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => dialog.close()))
  // A click on the backdrop lands on the dialog element itself.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
}

// The street index is 0.8 MB, so load it only when the person starts a search.
function createStreetLoader(): () => Promise<ReadonlyArray<StreetEntry>> {
  const streets: { request: Promise<ReadonlyArray<StreetEntry>> | null } = { request: null }
  return () => {
    streets.request ??= fetchJson(`${import.meta.env.BASE_URL}data/addresses/streets.json`)
      .then(parseStreetIndex)
      .catch((error: unknown) => {
        streets.request = null
        throw error
      })
    return streets.request
  }
}

function startApp(context: AppContext, initial: AppState): void {
  // The one piece of mutable state: the latest UI state, replaced on each change.
  let state = initial
  let scheduled = false
  const closeDetail = (): void => update({ ...state, selected: null })
  const update = (next: AppState): void => {
    const previous = state
    const maxCommute = next.commute.times === null ? null : next.commute.maxMinutes
    state = { ...next, selection: { ...next.selection, maxCommute } }
    // A late download in the same frame must not cancel a selection or a request for route details.
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      const wasPopup = context.detailPopup.isOpen()
      const spot = render(context, state, closeDetail, rowHandlers)
      const changed = state.selected !== previous.selected
      if (state.selected !== null && (changed || (wasPopup && !popupLayout.matches))) revealDetail(context)
      if (spot && state.commute.times && (changed || state.commute.times !== previous.commute.times)) {
        client.findLegs(spot)
      }
    })
  }
  const toggleAmenity = (amenity: Amenity): void => {
    const openAmenity = state.openAmenity === amenity ? null : state.openAmenity
    update({ ...state, openAmenity, selection: selectAmenity(state.selection, amenity) })
  }
  const setRadius = (amenity: Amenity, radius: number | null): void =>
    update({ ...state, selection: setAmenityRadius(state.selection, amenity, radius) })
  const rowHandlers: AmenityListHandlers = {
    onToggleOpen: (amenity) => update({ ...state, openAmenity: state.openAmenity === amenity ? null : amenity }),
    onRadius: setRadius,
    onReset: (amenity) => setRadius(amenity, null),
    onRemove: toggleAmenity,
  }
  createPicker(toggleAmenity)
  startDialog(ui.picker, ui.addAmenity)
  startDialog(ui.infoDialog, ui.infoButton)
  startDialog(ui.tipDialog, ui.tipButton)
  startShare(ui.share, () => window.location.href)
  startDialog(ui.shareDialog, ui.share.button)
  ui.resultsToggle.addEventListener('click', () => {
    const show = ui.results.hidden
    ui.results.hidden = !show
    ui.resultsToggle.setAttribute('aria-expanded', String(show))
    ui.resultsToggle.textContent = show ? 'Hide results' : 'Show results'
    if (show) {
      renderResults(context, state)
      ui.results.scrollIntoView({ block: 'nearest' })
    }
  })
  window.addEventListener('hashchange', (event) => {
    const selection = readSelection(new URL(event.newURL).hash)
    ui.avoidSection.open = selection.avoid.length > 0
    update({ ...state, selection, openAmenity: null })
  })
  createChips(ui.avoidChips, AVOID_LABELS, AVOID_TYPES, (type) => {
    const selection = selectAvoidType(state.selection, type)
    const openAmenity = selection.amenities.find((item) => item === state.openAmenity) ?? null
    update({ ...state, selection, openAmenity })
  })
  ui.avoidRadius.addEventListener('input', () =>
    update({ ...state, selection: { ...state.selection, avoidRadius: Number(ui.avoidRadius.value) } }),
  )
  ui.radius.addEventListener('input', () =>
    update({ ...state, selection: { ...state.selection, radius: Number(ui.radius.value) } }),
  )
  ui.radius.addEventListener('change', () =>
    update({ ...state, selection: commitDefaultRadius(state.selection, Number(ui.radius.value)) }),
  )
  const addressSource: AddressSource = {
    index: context.addressIndex,
    chunks: context.addressChunks,
    loadStreets: createStreetLoader(),
  }
  const reloadDetail = startDetailLoading(context, () => state.commute.times)
  const reloadAddresses = startAddressLoading(context, () => state.commute.times)
  const updateCommute = (change: Partial<CommuteState>): void =>
    update({ ...state, commute: { ...state.commute, ...change } })
  const client = createCommuteClient(startCommuteWorker, new URL('data/', document.baseURI).href, {
    onTimes: (times) => {
      const commute = { ...state.commute, times, message: '' }
      update({ ...state, commute, selectedLegs: null })
      const { hexes, avoid } = context.overview
      setOverviewHexes(context.map, hexFeatureCollection(hexes, avoid, allIndexes(hexes), times.overview))
      reloadDetail()
      reloadAddresses()
    },
    onLegs: (spot, legs) => update({ ...state, selectedLegs: { spot, legs } }),
    // Old times can belong to a different address or mode, so remove them.
    onError: (message) => updateCommute({ times: null, message: `Could not find the commute times. ${message}` }),
  })
  const search = (workplace: Workplace, mode: CommuteMode): void => {
    updateCommute({ workplace, mode, times: null, message: COMMUTE_PENDING })
    client.findTimes(workplace, mode)
  }
  startAddressBox(ui.work, addressSource, ({ label, position }) => {
    ui.work.input.value = label
    const workplace = { label, ...position }
    setWorkMarker(context.map, context.workMarker, workplace)
    search(workplace, state.commute.mode)
  })
  ui.work.input.addEventListener('input', () => {
    if (state.commute.workplace === null || ui.work.input.value === state.commute.workplace.label) return
    client.cancel()
    setWorkMarker(context.map, context.workMarker, null)
    updateCommute({ workplace: null, times: null, message: '' })
  })
  createModeSwitch((mode) => {
    if (state.commute.workplace !== null) search(state.commute.workplace, mode)
  })
  ui.commuteMax.addEventListener('input', () => updateCommute({ maxMinutes: Number(ui.commuteMax.value) }))
  const select = (selected: Selected | null): void => update({ ...state, selected })
  onMapClick(context.map, {
    onAddress: (chunk, index) => select({ kind: 'address', chunk, index }),
    onHex: (cell) => select(cell === null ? null : { kind: 'hex', cell }),
  })
  startAddressBox(ui.search, addressSource, ({ chunk, index, position }: FoundAddress) => {
    flyToPosition(context.map, position, searchOffset(ui.panel.getBoundingClientRect()))
    select({ kind: 'address', chunk, index })
  })
  popupLayout.addEventListener('change', () => update(state))
  context.map.on('resize', () => {
    if (context.detailPopup.isOpen()) panPopupIntoView(context.map, context.detailPopup)
  })
  render(context, state, closeDetail, rowHandlers)
  loadPlaces()
    .then((places) => update({ ...state, places }))
    .catch((error: unknown) => showError('places', `Could not load the place names. ${errorText(error)}`))
}

// The 1.6 MB of names are only for the details, so they load after the map shows.
async function loadPlaces(): Promise<PlacesByAmenity> {
  const json = await fetchJson(`${import.meta.env.BASE_URL}data/places.json`)
  return groupPlacesByAmenity(parsePlacesFile(json).places)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

function showError(source: 'map' | 'addresses' | 'places', message: string): void {
  ui.status.dataset.source = source
  ui.status.textContent = message
  ui.status.classList.add('error')
  ui.status.hidden = false
}

function clearAddressError(): void {
  if (ui.status.dataset.source === 'addresses') ui.status.hidden = true
}

// Returns a function that builds the features again, for new commute times.
function startDetailLoading(context: AppContext, commuteTimes: () => CommuteTimes | null): () => void {
  // The area that the detail source covers now, or null before the first load.
  let loaded: Bounds | null = null
  const refresh = (): void => {
    const view = viewBounds(context.map)
    if (!shouldReloadDetail(context.map.getZoom(), DETAIL_PREFETCH_ZOOM, view, loaded)) return
    const area = padBounds(view, DETAIL_VIEW_PADDING)
    const indexes = indexesInBounds(context.detailCenters, area)
    if (indexes.length > MAX_DETAIL_HEXES) return
    const { hexes, avoid } = context.detail
    setDetailHexes(context.map, hexFeatureCollection(hexes, avoid, indexes, commuteTimes()?.detail))
    loaded = area
  }
  context.map.on('moveend', refresh)
  refresh()
  return () => {
    loaded = null
    refresh()
  }
}

function startAddressLoading(context: AppContext, commuteTimes: () => CommuteTimes | null): () => void {
  // Each move starts a new request. Only the newest one may draw its dots.
  let latest = 0
  const refresh = (): void => {
    const request = latest + 1
    latest = request
    if (context.map.getZoom() < ADDRESS_PREFETCH_ZOOM) {
      clearAddressError()
      return
    }
    const area = padBounds(viewBounds(context.map), DETAIL_VIEW_PADDING)
    const infos = chunksInBounds(context.addressIndex.chunks, area)
    Promise.all(infos.map((info) => context.addressChunks.load(info)))
      .then((loaded) => {
        if (request !== latest) return
        const chunks = loaded.map(({ chunk }) => chunk)
        setAddresses(context.map, addressFeatureCollection(chunks, area, context.detail, commuteTimes()?.detail))
        clearAddressError()
      })
      .catch((error: unknown) => {
        if (request === latest) showError('addresses', `Could not load the addresses. ${errorText(error)}`)
      })
  }
  context.map.on('moveend', refresh)
  refresh()
  return refresh
}

async function loadAddressChunk(info: AddressChunkInfo, distanceStep: number): Promise<LoadedChunk> {
  const base = `${import.meta.env.BASE_URL}data/addresses/${info.cell}`
  const [bytes, textJson] = await Promise.all([fetchBytes(`${base}.bin.gz`), fetchJson(`${base}.json`)])
  const chunk = decodeAddressChunk(info, distanceStep, await gunzipIfNeeded(bytes))
  return { chunk, text: parseAddressText(textJson, info.count) }
}

interface BinaryFile {
  readonly meta: unknown
  readonly bytes: Uint8Array
}

async function loadBinaryFile(name: string): Promise<BinaryFile> {
  const base = import.meta.env.BASE_URL
  const [meta, bytes] = await Promise.all([
    fetchJson(`${base}data/${name}.json`),
    fetchBytes(`${base}data/${name}.bin.gz`),
  ])
  return { meta, bytes: await gunzipIfNeeded(bytes) }
}

async function loadGrid(hexFile: string, avoidFile: string): Promise<HexGrid> {
  const [hexData, avoidData] = await Promise.all([loadBinaryFile(hexFile), loadBinaryFile(avoidFile)])
  const hexes = decodeHexes(parseHexMeta(hexData.meta), hexData.bytes)
  const avoid = decodeAvoidTable(parseAvoidMeta(avoidData.meta), avoidData.bytes)
  // The rows match by position, so two files from different runs must not mix.
  if (hexes.count !== avoid.count) throw new Error(`${avoidFile} does not match ${hexFile}`)
  return { hexes, avoid }
}

async function loadData(): Promise<AppData> {
  const base = import.meta.env.BASE_URL
  const [overview, detail, addressJson, countBytes] = await Promise.all([
    loadGrid('hexes-r9', 'avoid-r9'),
    loadGrid('hexes', 'avoid'),
    fetchJson(`${base}data/addresses/index.json`),
    fetchBytes(`${base}data/address-counts.bin.gz`),
  ])
  const addressCounts = decodeAddressCounts(await gunzipIfNeeded(countBytes), detail.hexes.count)
  const addressIndex = parseAddressIndex(addressJson)
  return {
    overview,
    detail,
    detailCenters: computeCenters(detail.hexes),
    addressIndex,
    addressCounts,
  }
}

async function main(): Promise<void> {
  const [map, data] = await Promise.all([createMap(requireElement('map', HTMLDivElement)), loadData()])
  const initial: AppState = {
    selection: readSelection(window.location.hash),
    commute: {
      workplace: null,
      mode: DEFAULT_COMMUTE_MODE,
      maxMinutes: Number(ui.commuteMax.value),
      times: null,
      message: '',
    },
    selectedLegs: null,
    selected: null,
    places: new Map(),
    openAmenity: null,
  }
  // A shared link with places to avoid opens that section, so the filter is not hidden.
  ui.avoidSection.open = initial.selection.avoid.length > 0
  const overviewHexes = hexFeatureCollection(data.overview.hexes, data.overview.avoid, allIndexes(data.overview.hexes))
  addHexLayers(map, overviewHexes, fillColorExpression(initial.selection))
  ui.release.textContent = `· ${data.detail.hexes.release}`
  const context: AppContext = {
    map,
    detailPopup: createDetailPopup(),
    workMarker: createWorkMarker(),
    ...data,
    hexAreaKm2: getHexagonAreaAvg(data.detail.hexes.resolution, 'km2'),
    addressChunks: createChunkCache(
      (info) => loadAddressChunk(info, data.addressIndex.distanceStep),
      MAX_CACHED_CHUNKS,
    ),
  }
  startApp(context, initial)
  ui.panel.inert = false
  ui.status.hidden = true
}

main().catch((error: unknown) => {
  showError('map', errorText(error) || 'Could not load the map.')
  const reload = element('button', { text: 'Reload', attributes: { type: 'button' } })
  reload.addEventListener('click', () => window.location.reload())
  ui.status.append(reload)
})
