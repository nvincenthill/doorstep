import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { getHexagonAreaAvg } from 'h3-js'
import type { Map as MapLibreMap, Popup } from 'maplibre-gl'

import { AMENITIES, AMENITY_LABELS, DEFAULT_AMENITIES } from './amenities'
import { amenityIcon } from './amenity-icon'
import { AVOID_LABELS, AVOID_TYPES } from './avoid'
import { decodeAvoidTable, parseAvoidMeta } from './avoid-binary'
import { fetchBytes, fetchJson, parsePlacesFile } from './data'
import { createDetailPopup, panPopupIntoView, POPUP_MIN_WIDTH, showDetailPopup } from './detail-popup'
import { requireElement } from './dom'
import { walkMinutes } from './geo'
import { decodeHexes, gunzipIfNeeded, parseHexMeta } from './hex-binary'
import { describeHex, type HexGrid } from './hex-detail'
import { allIndexes, hexFeatureCollection } from './hex-features'
import { computeCenters, indexesInBounds, padBounds, shouldReloadDetail, type Bounds, type HexCenters } from './hex-viewport'
import {
  addHexLayers,
  createMap,
  DETAIL_ZOOM,
  onHexClick,
  setDetailHexes,
  setHexFillColor,
  setSelectedCell,
  viewBounds,
} from './map'
import { groupPlacesByAmenity, type PlacesByAmenity } from './nearest'
import { createChips, renderDetail, renderRadius, renderSummary, syncChips } from './panel'
import { countMatches, fillColorExpression, type Selection } from './scoring'
import { selectAmenity, selectAvoidType } from './selection'

interface AppState {
  readonly selection: Selection
  readonly selectedCell: string | null
}

interface AppData {
  readonly overview: HexGrid
  readonly detail: HexGrid
  readonly detailCenters: HexCenters
  readonly placesByAmenity: PlacesByAmenity
}

interface AppContext extends AppData {
  readonly map: MapLibreMap
  readonly detailPopup: Popup
  readonly hexAreaKm2: number
}

// Load the detail hexes a little before they show, and for a margin around the
// view, so a small pan does not need a reload.
const DETAIL_PREFETCH_ZOOM = DETAIL_ZOOM - 0.5
const DETAIL_VIEW_PADDING = 0.5
// A guard for very large screens: past this, keep the old detail data.
const MAX_DETAIL_HEXES = 60_000

const popupLayout = window.matchMedia(`(min-width: ${POPUP_MIN_WIDTH}px)`)

const ui = {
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
}

function placeDetail(context: AppContext, selectedCell: string | null): void {
  if (selectedCell !== null && popupLayout.matches) {
    showDetailPopup(context.map, context.detailPopup, ui.detail, selectedCell)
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

function render(context: AppContext, state: AppState, update: (next: AppState) => void): void {
  const { selection, selectedCell } = state
  setHexFillColor(context.map, fillColorExpression(selection))
  setSelectedCell(context.map, selectedCell)
  syncChips(ui.chips, ui.amenityCount, selection.amenities)
  syncChips(ui.avoidChips, ui.avoidCount, selection.avoid)
  ui.radiusGroup.hidden = selection.amenities.length === 0
  ui.avoidRadiusGroup.hidden = selection.avoid.length === 0
  renderRadius(ui.radius, ui.radiusValue, selection.radius)
  renderRadius(ui.avoidRadius, ui.avoidRadiusValue, selection.avoidRadius)
  ui.walkHint.textContent = `About ${walkMinutes(selection.radius)} min`
  const counts = countMatches(context.detail.hexes, context.detail.avoid, selection)
  renderSummary(ui.summaryHeadline, ui.summaryDetail, ui.legend, counts, selection, context.hexAreaKm2)
  const detail =
    selectedCell === null
      ? null
      : describeHex(selectedCell, [context.detail, context.overview], selection, context.placesByAmenity)
  renderDetail(ui.detail, detail, selection, () => update({ ...state, selectedCell: null }))
  placeDetail(context, selectedCell)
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
  onHexClick(context.map, (cell) => update({ ...state, selectedCell: cell }, () => revealDetail(context)))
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
  const [overview, detail, placesJson] = await Promise.all([
    loadGrid('hexes-r9', 'avoid-r9'),
    loadGrid('hexes', 'avoid'),
    fetchJson(`${base}data/places.json`),
  ])
  const placesByAmenity = groupPlacesByAmenity(parsePlacesFile(placesJson).places)
  return { overview, detail, detailCenters: computeCenters(detail.hexes), placesByAmenity }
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
    selectedCell: null,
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
  }
  startApp(context, initial)
  startDetailLoading(context)
}

main().catch((error: unknown) => {
  ui.status.textContent = `Could not load the map data. ${error instanceof Error ? error.message : ''}`
  ui.status.classList.add('error')
})
