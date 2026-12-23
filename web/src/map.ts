import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection, Polygon } from 'geojson'
import { Map as MapLibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

import type { HexProperties } from './hex-features'

const BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const HEX_SOURCE = 'hexes'
const HEX_FILL_LAYER = 'hex-fill'
const HEX_SELECTED_LAYER = 'hex-selected'
const NO_CELL = ''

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

export function addHexLayers(
  map: MapLibreMap,
  hexes: FeatureCollection<Polygon, HexProperties>,
  fillColor: ExpressionSpecification | string,
): void {
  const beforeId = firstLabelLayerId(map)
  map.addSource(HEX_SOURCE, { type: 'geojson', data: hexes, promoteId: 'cell', buffer: 0, tolerance: 0.2 })
  map.addLayer(
    {
      id: HEX_FILL_LAYER,
      type: 'fill',
      source: HEX_SOURCE,
      paint: { 'fill-color': fillColor, 'fill-opacity': 0.72, 'fill-antialias': false },
    },
    beforeId,
  )
  map.addLayer(
    {
      id: HEX_SELECTED_LAYER,
      type: 'line',
      source: HEX_SOURCE,
      filter: ['==', ['get', 'cell'], NO_CELL],
      paint: { 'line-color': '#111827', 'line-width': 2.5 },
    },
    beforeId,
  )
}

export function setHexFillColor(map: MapLibreMap, fillColor: ExpressionSpecification | string): void {
  map.setPaintProperty(HEX_FILL_LAYER, 'fill-color', fillColor)
}

export function setSelectedCell(map: MapLibreMap, cell: string | null): void {
  map.setFilter(HEX_SELECTED_LAYER, ['==', ['get', 'cell'], cell ?? NO_CELL])
}

export function onHexClick(map: MapLibreMap, handler: (cell: string | null) => void): void {
  map.on('click', (event) => {
    const [feature] = map.queryRenderedFeatures(event.point, { layers: [HEX_FILL_LAYER] })
    const cell = feature?.properties.cell
    handler(typeof cell === 'string' ? cell : null)
  })
  map.on('mouseenter', HEX_FILL_LAYER, () => {
    map.getCanvas().style.cursor = 'pointer'
  })
  map.on('mouseleave', HEX_FILL_LAYER, () => {
    map.getCanvas().style.cursor = ''
  })
}

export function flyToCell(map: MapLibreMap, lon: number, lat: number): void {
  map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 14), duration: 600 })
}
