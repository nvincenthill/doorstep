import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { getHexagonAreaAvg } from 'h3-js'
import type { Map as MapLibreMap } from 'maplibre-gl'

import { DEFAULT_AMENITIES, toggleAmenity } from './amenities'
import { fetchBytes, fetchJson, parsePlacesFile } from './data'
import { requireElement } from './dom'
import { decodeHexes, gunzipIfNeeded, parseHexMeta, type HexTable } from './hex-binary'
import { describeHex } from './hex-detail'
import { allIndexes, hexCenter, hexFeatureCollection } from './hex-features'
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
import { createAmenityChips, renderDetail, renderLegend, renderRadius, renderSummary, syncAmenityChips } from './panel'
import { countMatches, fillColorExpression, type Selection } from './scoring'

interface AppState {
  readonly selection: Selection
  readonly selectedCell: string | null
}

interface AppData {
  readonly overview: HexTable
  readonly detail: HexTable
  readonly detailCenters: HexCenters
  readonly placesByAmenity: PlacesByAmenity
}

interface AppContext extends AppData {
  readonly map: MapLibreMap
  readonly hexAreaKm2: number
}

// Load the detail hexes a little before they show, and for a margin around the
// view, so a small pan does not need a reload.
const DETAIL_PREFETCH_ZOOM = DETAIL_ZOOM - 0.5
const DETAIL_VIEW_PADDING = 0.5
// A guard for very large screens: past this, keep the old detail data.
const MAX_DETAIL_HEXES = 60_000

const ui = {
  chips: requireElement('amenity-chips', HTMLDivElement),
  radius: requireElement('radius', HTMLInputElement),
  radiusValue: requireElement('radius-value', HTMLOutputElement),
  walkHint: requireElement('walk-hint', HTMLSpanElement),
  summaryHeadline: requireElement('summary-headline', HTMLParagraphElement),
  summaryDetail: requireElement('summary-detail', HTMLParagraphElement),
  legend: requireElement('legend', HTMLDivElement),
  detail: requireElement('detail', HTMLElement),
  release: requireElement('release', HTMLSpanElement),
  status: requireElement('status', HTMLDivElement),
}

function render(context: AppContext, state: AppState, update: (next: AppState) => void): void {
  const { selection, selectedCell } = state
  setHexFillColor(context.map, fillColorExpression(selection))
  setSelectedCell(context.map, selectedCell)
  syncAmenityChips(ui.chips, selection.amenities)
  renderRadius(ui.radiusValue, ui.walkHint, selection.radius)
  const counts = countMatches(context.detail, selection)
  renderSummary(ui.summaryHeadline, ui.summaryDetail, counts, selection.amenities.length, context.hexAreaKm2)
  renderLegend(ui.legend, selection.amenities.length)
  const detail =
    selectedCell === null
      ? null
      : describeHex(selectedCell, hexCenter(selectedCell), selection, context.placesByAmenity)
  renderDetail(ui.detail, detail, selection.radius, () => update({ ...state, selectedCell: null }))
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
  createAmenityChips(ui.chips, (amenity) =>
    update({ ...state, selection: { ...state.selection, amenities: toggleAmenity(state.selection.amenities, amenity) } }),
  )
  ui.radius.addEventListener('input', () =>
    update({ ...state, selection: { ...state.selection, radius: Number(ui.radius.value) } }),
  )
  // On a phone the details sit below the fold of the bottom sheet, so bring them into view.
  onHexClick(context.map, (cell) =>
    update({ ...state, selectedCell: cell }, () => ui.detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' })),
  )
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
    setDetailHexes(context.map, hexFeatureCollection(context.detail, indexes))
    loaded = area
  }
  context.map.on('moveend', refresh)
  refresh()
}

async function loadHexTable(name: string): Promise<HexTable> {
  const base = import.meta.env.BASE_URL
  const [metaJson, bytes] = await Promise.all([
    fetchJson(`${base}data/${name}.json`),
    fetchBytes(`${base}data/${name}.bin.gz`),
  ])
  return decodeHexes(parseHexMeta(metaJson), await gunzipIfNeeded(bytes))
}

async function loadData(): Promise<AppData> {
  const base = import.meta.env.BASE_URL
  const [overview, detail, placesJson] = await Promise.all([
    loadHexTable('hexes-r9'),
    loadHexTable('hexes'),
    fetchJson(`${base}data/places.json`),
  ])
  const placesByAmenity = groupPlacesByAmenity(parsePlacesFile(placesJson).places)
  return { overview, detail, detailCenters: computeCenters(detail), placesByAmenity }
}

async function main(): Promise<void> {
  const [map, data] = await Promise.all([createMap(requireElement('map', HTMLDivElement)), loadData()])
  const initial: AppState = {
    selection: { amenities: DEFAULT_AMENITIES, radius: Number(ui.radius.value) },
    selectedCell: null,
  }
  const overviewHexes = hexFeatureCollection(data.overview, allIndexes(data.overview))
  addHexLayers(map, overviewHexes, fillColorExpression(initial.selection))
  ui.release.textContent = `release ${data.detail.release}`
  ui.status.hidden = true
  const context: AppContext = { map, ...data, hexAreaKm2: getHexagonAreaAvg(data.detail.resolution, 'km2') }
  startApp(context, initial)
  startDetailLoading(context)
}

main().catch((error: unknown) => {
  ui.status.textContent = `Could not load the map data. ${error instanceof Error ? error.message : ''}`
  ui.status.classList.add('error')
})
