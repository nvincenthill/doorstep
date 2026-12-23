import type { ExpressionSpecification, FillLayerSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection, Polygon } from 'geojson'
import { Map as MapLibreMap, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

import { cellPolygon, type HexProperties } from './hex-features'
import type { Bounds } from './hex-viewport'

const BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const OVERVIEW_SOURCE = 'hexes-overview'
const OVERVIEW_LAYER = 'hexes-overview'
const DETAIL_SOURCE = 'hexes-detail'
const DETAIL_LAYER = 'hexes-detail'
const HEX_FILL_LAYERS = [OVERVIEW_LAYER, DETAIL_LAYER]
const HEX_SELECTED_SOURCE = 'hex-selected'
const HEX_SELECTED_LAYER = 'hex-selected'

// MapLibre 6 finds its worker next to its own module file. After Vite bundles
// the library, that file does not exist, so give MapLibre the emitted URL.
setWorkerUrl(workerUrl)

export function createMap(container: HTMLElement): Promise<MapLibreMap> {
  const map = new MapLibreMap({
    container,
    style: BASEMAP_STYLE,
    center: [-122.3, 37.78],
    zoom: 10,
    minZoom: 8,
    maxBounds: [
      [-123.8, 36.5],
      [-120.5, 39.3],
    ],
    attributionControl: { compact: true },
  })
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  return new Promise((resolve) => map.once('load', () => resolve(map)))
}

// Put the hexes under the basemap labels, so street and place names stay readable.
function firstLabelLayerId(map: MapLibreMap): string | undefined {
  return map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
}

// At zoom 13 a 66 m hexagon is about 9 px wide, so it reads as a shape. Below
// that, the 175 m grid looks the same and costs a quarter of the memory.
export const DETAIL_ZOOM = 13

interface ZoomRange {
  readonly minzoom?: number
  readonly maxzoom?: number
}

function fillLayer(
  id: string,
  source: string,
  fillColor: ExpressionSpecification | string,
  zoomRange: ZoomRange,
): FillLayerSpecification {
  return {
    id,
    type: 'fill',
    source,
    ...zoomRange,
    paint: { 'fill-color': fillColor, 'fill-opacity': 0.72, 'fill-antialias': false },
  }
}

export function addHexLayers(
  map: MapLibreMap,
  overview: FeatureCollection<Polygon, HexProperties>,
  fillColor: ExpressionSpecification | string,
): void {
  const beforeId = firstLabelLayerId(map)
  map.addSource(OVERVIEW_SOURCE, { type: 'geojson', data: overview, buffer: 0, tolerance: 0.2 })
  map.addSource(DETAIL_SOURCE, { type: 'geojson', data: emptyCollection(), buffer: 0, tolerance: 0.2 })
  // The outline has its own one-feature source. On the big sources, tiles cut
  // the hexagons at tile edges, and a line layer would draw those cuts.
  map.addSource(HEX_SELECTED_SOURCE, { type: 'geojson', data: emptyCollection() })
  map.addLayer(fillLayer(OVERVIEW_LAYER, OVERVIEW_SOURCE, fillColor, { maxzoom: DETAIL_ZOOM }), beforeId)
  map.addLayer(fillLayer(DETAIL_LAYER, DETAIL_SOURCE, fillColor, { minzoom: DETAIL_ZOOM }), beforeId)
  map.addLayer(
    {
      id: HEX_SELECTED_LAYER,
      type: 'line',
      source: HEX_SELECTED_SOURCE,
      paint: { 'line-color': '#111827', 'line-width': 2.5 },
    },
    beforeId,
  )
}

export function setDetailHexes(map: MapLibreMap, hexes: FeatureCollection<Polygon, HexProperties>): void {
  map.getSource<GeoJSONSource>(DETAIL_SOURCE)?.setData(hexes)
}

export function viewBounds(map: MapLibreMap): Bounds {
  const bounds = map.getBounds()
  return { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() }
}

export function setHexFillColor(map: MapLibreMap, fillColor: ExpressionSpecification | string): void {
  HEX_FILL_LAYERS.forEach((layer) => map.setPaintProperty(layer, 'fill-color', fillColor))
}

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

export function setSelectedCell(map: MapLibreMap, cell: string | null): void {
  const source = map.getSource<GeoJSONSource>(HEX_SELECTED_SOURCE)
  if (source === undefined) return
  const selected: FeatureCollection =
    cell === null
      ? emptyCollection()
      : { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: cellPolygon(cell), properties: {} }] }
  source.setData(selected)
}

export function onHexClick(map: MapLibreMap, handler: (cell: string | null) => void): void {
  map.on('click', (event) => {
    const [feature] = map.queryRenderedFeatures(event.point, { layers: HEX_FILL_LAYERS })
    const cell = feature?.properties.cell
    handler(typeof cell === 'string' ? cell : null)
  })
  HEX_FILL_LAYERS.forEach((layer) => {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = ''
    })
  })
}
