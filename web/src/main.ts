import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'

import { getHexagonAreaAvg } from 'h3-js'
import type { Map as MapLibreMap } from 'maplibre-gl'

import { DEFAULT_AMENITIES, toggleAmenity } from './amenities'
import { fetchJson, parseHexFile, parsePlacesFile, type HexFile } from './data'
import { requireElement } from './dom'
import { describeHex } from './hex-detail'
import { hexCenter, hexFeatureCollection } from './hex-features'
import { addHexLayers, createMap, onHexClick, setHexFillColor, setSelectedCell } from './map'
import { groupPlacesByAmenity, type PlacesByAmenity } from './nearest'
import { createAmenityChips, renderDetail, renderLegend, renderRadius, renderSummary, syncAmenityChips } from './panel'
import { countMatches, fillColorExpression, type Selection } from './scoring'

const H3_RESOLUTION = 9

interface AppState {
  readonly selection: Selection
  readonly selectedCell: string | null
}

interface AppContext {
  readonly map: MapLibreMap
  readonly hexFile: HexFile
  readonly placesByAmenity: PlacesByAmenity
  readonly hexAreaKm2: number
}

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
  const counts = countMatches(context.hexFile.hexes, selection)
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

async function loadData(): Promise<{ hexFile: HexFile; placesByAmenity: PlacesByAmenity }> {
  const base = import.meta.env.BASE_URL
  const [hexJson, placesJson] = await Promise.all([
    fetchJson(`${base}data/hexes.json`),
    fetchJson(`${base}data/places.json`),
  ])
  const hexFile = parseHexFile(hexJson)
  const placesByAmenity = groupPlacesByAmenity(parsePlacesFile(placesJson).places)
  return { hexFile, placesByAmenity }
}

async function main(): Promise<void> {
  const [map, data] = await Promise.all([createMap(requireElement('map', HTMLDivElement)), loadData()])
  const initial: AppState = {
    selection: { amenities: DEFAULT_AMENITIES, radius: Number(ui.radius.value) },
    selectedCell: null,
  }
  addHexLayers(map, hexFeatureCollection(data.hexFile.hexes), fillColorExpression(initial.selection))
  ui.release.textContent = `release ${data.hexFile.release}`
  ui.status.hidden = true
  startApp({ map, ...data, hexAreaKm2: getHexagonAreaAvg(H3_RESOLUTION, 'km2') }, initial)
}

main().catch((error: unknown) => {
  ui.status.textContent = `Could not load the map data. ${error instanceof Error ? error.message : ''}`
  ui.status.classList.add('error')
})
