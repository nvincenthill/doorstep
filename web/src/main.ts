import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { getHexagonAreaAvg } from 'h3-js'
import type { Map as MapLibreMap, Popup } from 'maplibre-gl'

import {
  addressLabel,
  decodeAddressChunk,
  parseAddressIndex,
  parseAddressText,
  type AddressChunkInfo,
  type AddressIndex,
} from './address-binary'
import { addressFeatureCollection } from './address-features'
import { chunksInBounds, createChunkCache, type ChunkCache, type LoadedChunk } from './address-loader'
import { findAddressIndex, parseStreetIndex, suggestAddresses, type StreetEntry, type Suggestion } from './address-search'
import { AMENITIES, AMENITY_LABELS, DEFAULT_AMENITIES } from './amenities'
import { amenityIcon } from './amenity-icon'
import { AVOID_LABELS, AVOID_TYPES } from './avoid'
import { decodeAvoidTable, parseAvoidMeta } from './avoid-binary'
import { fetchBytes, fetchJson, parsePlacesFile } from './data'
import { createDetailPopup, panPopupIntoView, POPUP_MIN_WIDTH, searchOffset, showDetailPopup } from './detail-popup'
import { element, requireElement } from './dom'
import { walkMinutes } from './geo'
import { decodeAddressCounts, decodeHexes, gunzipIfNeeded, parseHexMeta } from './hex-binary'
import { describeAddress, describeHex, type Detail, type HexGrid } from './hex-detail'
import { allIndexes, hexFeatureCollection } from './hex-features'
import { computeCenters, indexesInBounds, padBounds, shouldReloadDetail, type Bounds, type HexCenters } from './hex-viewport'
import {
  addHexLayers,
  ADDRESS_ZOOM,
  createMap,
  DETAIL_ZOOM,
  flyToPosition,
  onMapClick,
  setAddresses,
  setDetailHexes,
  setMatchColor,
  setSelectedAddress,
  setSelectedCell,
  viewBounds,
} from './map'
import { groupPlacesByAmenity, type PlacesByAmenity } from './nearest'
import { createChips, renderDetail, renderRadius, renderSummary, syncChips } from './panel'
import { fillColorExpression, summarize, type Selection } from './scoring'
import { selectAmenity, selectAvoidType } from './selection'

type Selected =
  | { readonly kind: 'hex'; readonly cell: string }
  | { readonly kind: 'address'; readonly chunk: string; readonly index: number }

interface AppState {
  readonly selection: Selection
  readonly selected: Selected | null
}

interface AppData {
  readonly overview: HexGrid
  readonly detail: HexGrid
  readonly detailCenters: HexCenters
  readonly placesByAmenity: PlacesByAmenity
  readonly addressIndex: AddressIndex
  readonly addressCounts: Uint16Array
}

interface AppContext extends AppData {
  readonly map: MapLibreMap
  readonly detailPopup: Popup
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
const MAX_SUGGESTIONS = 8

const popupLayout = window.matchMedia(`(min-width: ${POPUP_MIN_WIDTH}px)`)

const ui = {
  panel: requireElement('panel', HTMLElement),
  chips: requireElement('amenity-chips', HTMLDivElement),
  amenityCount: requireElement('amenity-count', HTMLSpanElement),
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
  searchForm: requireElement('search-form', HTMLFormElement),
  search: requireElement('address-search', HTMLInputElement),
  suggestions: requireElement('address-suggestions', HTMLDataListElement),
  searchStatus: requireElement('search-status', HTMLParagraphElement),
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
  // On a phone the details sit below the fold of the bottom sheet, so bring them into view.
  ui.detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

function describeSelected(context: AppContext, selected: Selected | null, selection: Selection): Detail | null {
  if (selected === null) return null
  if (selected.kind === 'hex') {
    return describeHex(selected.cell, [context.detail, context.overview], selection, context.placesByAmenity)
  }
  // The chunk of a selected dot is on the map, so it is in the cache.
  const loaded = context.addressChunks.peek(selected.chunk)
  if (loaded === undefined) return null
  const label = addressLabel(loaded.text, selected.index)
  return describeAddress(loaded.chunk, selected.index, label, context.detail, selection, context.placesByAmenity)
}

function render(context: AppContext, state: AppState, update: (next: AppState) => void): void {
  const { selection, selected } = state
  setMatchColor(context.map, fillColorExpression(selection))
  const detail = describeSelected(context, selected, selection)
  setSelectedCell(context.map, detail?.kind === 'hex' ? detail.cell : null)
  setSelectedAddress(context.map, detail?.kind === 'address' ? detail.position : null)
  syncChips(ui.chips, ui.amenityCount, selection.amenities)
  syncChips(ui.avoidChips, ui.avoidCount, selection.avoid)
  ui.radiusGroup.hidden = selection.amenities.length === 0
  ui.avoidRadiusGroup.hidden = selection.avoid.length === 0
  renderRadius(ui.radius, ui.radiusValue, selection.radius)
  renderRadius(ui.avoidRadius, ui.avoidRadiusValue, selection.avoidRadius)
  ui.walkHint.textContent = `About ${walkMinutes(selection.radius)} min`
  const { counts, addresses } = summarize(context.detail.hexes, context.detail.avoid, selection, context.addressCounts)
  renderSummary(ui.summaryHeadline, ui.summaryDetail, ui.legend, counts, selection, context.hexAreaKm2, addresses)
  renderDetail(ui.detail, detail, selection, () => update({ ...state, selected: null }))
  placeDetail(context, detail)
}

function startApp(context: AppContext, initial: AppState): void {
  // The one piece of mutable state: the latest UI state, replaced on each change.
  let state = initial
  let frame = 0
  const update = (next: AppState, afterRender?: () => void): void => {
    state = next
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      render(context, state, update)
      afterRender?.()
    })
  }
  createChips(
    ui.chips,
    AMENITY_LABELS,
    AMENITIES,
    (amenity) => update({ ...state, selection: selectAmenity(state.selection, amenity) }),
    amenityIcon,
  )
  createChips(ui.avoidChips, AVOID_LABELS, AVOID_TYPES, (type) =>
    update({ ...state, selection: selectAvoidType(state.selection, type) }),
  )
  ui.avoidRadius.addEventListener('input', () =>
    update({ ...state, selection: { ...state.selection, avoidRadius: Number(ui.avoidRadius.value) } }),
  )
  ui.radius.addEventListener('input', () =>
    update({ ...state, selection: { ...state.selection, radius: Number(ui.radius.value) } }),
  )
  const select = (selected: Selected | null): void => update({ ...state, selected }, () => revealDetail(context))
  onMapClick(context.map, {
    onAddress: (chunk, index) => select({ kind: 'address', chunk, index }),
    onHex: (cell) => select(cell === null ? null : { kind: 'hex', cell }),
  })
  startAddressSearch(context, (chunk, index) => select({ kind: 'address', chunk, index }))
  popupLayout.addEventListener('change', () => update(state))
  context.map.on('resize', () => {
    if (context.detailPopup.isOpen()) panPopupIntoView(context.map, context.detailPopup)
  })
  render(context, state, update)
}

function startDetailLoading(context: AppContext): void {
  // The area that the detail source covers now, or null before the first load.
  let loaded: Bounds | null = null
  const refresh = (): void => {
    const view = viewBounds(context.map)
    if (!shouldReloadDetail(context.map.getZoom(), DETAIL_PREFETCH_ZOOM, view, loaded)) return
    const area = padBounds(view, DETAIL_VIEW_PADDING)
    const indexes = indexesInBounds(context.detailCenters, area)
    if (indexes.length > MAX_DETAIL_HEXES) return
    setDetailHexes(context.map, hexFeatureCollection(context.detail.hexes, context.detail.avoid, indexes))
    loaded = area
  }
  context.map.on('moveend', refresh)
  refresh()
}

function startAddressLoading(context: AppContext): void {
  // Each move starts a new request. Only the newest one may draw its dots.
  let latest = 0
  const refresh = (): void => {
    if (context.map.getZoom() < ADDRESS_PREFETCH_ZOOM) return
    const request = latest + 1
    latest = request
    const area = padBounds(viewBounds(context.map), DETAIL_VIEW_PADDING)
    const infos = chunksInBounds(context.addressIndex.chunks, area)
    Promise.all(infos.map((info) => context.addressChunks.load(info)))
      .then((loaded) => {
        if (request !== latest) return
        const chunks = loaded.map(({ chunk }) => chunk)
        setAddresses(context.map, addressFeatureCollection(chunks, area, context.detail))
      })
      .catch((error: unknown) => {
        ui.status.textContent = `Could not load the addresses. ${error instanceof Error ? error.message : ''}`
        ui.status.classList.add('error')
        ui.status.hidden = false
      })
  }
  context.map.on('moveend', refresh)
  refresh()
}

function showSearchStatus(text: string): void {
  ui.searchStatus.textContent = text
  ui.searchStatus.hidden = text === ''
}

interface Found {
  readonly loaded: LoadedChunk
  readonly index: number
}

// A long street crosses chunks. Take the chunk with the exact number, or else
// the first one with the street.
async function findSuggestion(context: AppContext, suggestion: Suggestion): Promise<Found | null> {
  const infos = suggestion.street.chunks.flatMap((position) => context.addressIndex.chunks[position] ?? [])
  const loaded = await Promise.all(infos.map((info) => context.addressChunks.load(info)))
  const found = loaded.flatMap((chunk) => {
    const index = findAddressIndex(chunk.text, suggestion.street, suggestion.number)
    return index === null ? [] : [{ loaded: chunk, index }]
  })
  const exact = found.find(({ loaded: chunk, index }) => chunk.text.number[index]?.toUpperCase() === suggestion.number)
  return exact ?? found[0] ?? null
}

function startAddressSearch(context: AppContext, onFound: (chunk: string, index: number) => void): void {
  // The street index is 0.8 MB, so load it only when the person starts a search.
  const streets: { request: Promise<ReadonlyArray<StreetEntry>> | null } = { request: null }
  const loadStreets = (): Promise<ReadonlyArray<StreetEntry>> => {
    streets.request ??= fetchJson(`${import.meta.env.BASE_URL}data/addresses/streets.json`).then(parseStreetIndex)
    return streets.request
  }
  const search = async (): Promise<void> => {
    const [suggestion] = suggestAddresses(await loadStreets(), ui.search.value, 1)
    if (suggestion === undefined) {
      showSearchStatus('No street matches. Try the street name and the city.')
      return
    }
    const found = await findSuggestion(context, suggestion)
    if (found === null) {
      showSearchStatus(`No address found on ${suggestion.street.name}.`)
      return
    }
    const { loaded, index } = found
    const label = addressLabel(loaded.text, index)
    const exact = suggestion.number === null || loaded.text.number[index]?.toUpperCase() === suggestion.number
    showSearchStatus(exact ? '' : `No ${suggestion.number ?? ''} on ${suggestion.street.name}. This is ${label}.`)
    const position = { lon: loaded.chunk.lon[index] ?? 0, lat: loaded.chunk.lat[index] ?? 0 }
    flyToPosition(context.map, position, searchOffset(ui.panel.getBoundingClientRect()))
    onFound(loaded.chunk.cell, index)
  }
  const fail = (error: unknown): void => {
    showSearchStatus(`The search failed. ${error instanceof Error ? error.message : ''}`)
  }
  ui.search.addEventListener('focus', () => void loadStreets().catch(fail), { once: true })
  ui.search.addEventListener('input', (event) => {
    showSearchStatus('')
    // A pick from the list arrives as an input event that is not typing.
    if (!(event instanceof InputEvent) || event.inputType === 'insertReplacementText') {
      search().catch(fail)
      return
    }
    loadStreets()
      .then((all) => {
        const options = suggestAddresses(all, ui.search.value, MAX_SUGGESTIONS)
        ui.suggestions.replaceChildren(...options.map((option) => element('option', { attributes: { value: option.label } })))
      })
      .catch(fail)
  })
  ui.searchForm.addEventListener('submit', (event) => {
    event.preventDefault()
    search().catch(fail)
  })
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
  const [overview, detail, placesJson, addressJson, countBytes] = await Promise.all([
    loadGrid('hexes-r9', 'avoid-r9'),
    loadGrid('hexes', 'avoid'),
    fetchJson(`${base}data/places.json`),
    fetchJson(`${base}data/addresses/index.json`),
    fetchBytes(`${base}data/address-counts.bin.gz`),
  ])
  const addressCounts = decodeAddressCounts(await gunzipIfNeeded(countBytes), detail.hexes.count)
  const placesByAmenity = groupPlacesByAmenity(parsePlacesFile(placesJson).places)
  const addressIndex = parseAddressIndex(addressJson)
  return {
    overview,
    detail,
    detailCenters: computeCenters(detail.hexes),
    placesByAmenity,
    addressIndex,
    addressCounts,
  }
}

async function main(): Promise<void> {
  const [map, data] = await Promise.all([createMap(requireElement('map', HTMLDivElement)), loadData()])
  const initial: AppState = {
    selection: {
      amenities: DEFAULT_AMENITIES,
      radius: Number(ui.radius.value),
      avoid: [],
      avoidRadius: Number(ui.avoidRadius.value),
    },
    selected: null,
  }
  const overviewHexes = hexFeatureCollection(data.overview.hexes, data.overview.avoid, allIndexes(data.overview.hexes))
  addHexLayers(map, overviewHexes, fillColorExpression(initial.selection))
  ui.release.textContent = `· ${data.detail.hexes.release}`
  ui.status.hidden = true
  const context: AppContext = {
    map,
    detailPopup: createDetailPopup(),
    ...data,
    hexAreaKm2: getHexagonAreaAvg(data.detail.hexes.resolution, 'km2'),
    addressChunks: createChunkCache(
      (info) => loadAddressChunk(info, data.addressIndex.distanceStep),
      MAX_CACHED_CHUNKS,
    ),
  }
  startApp(context, initial)
  startDetailLoading(context)
  startAddressLoading(context)
}

main().catch((error: unknown) => {
  ui.status.textContent = `Could not load the map data. ${error instanceof Error ? error.message : ''}`
  ui.status.classList.add('error')
})
