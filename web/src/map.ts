import type { ExpressionSpecification, FillLayerSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection, Point, Polygon } from 'geojson'
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

import type { AddressProperties } from './address-features'
import { element } from './dom'
import type { LonLat } from './hex-detail'
import { cellPolygon, type HexProperties } from './hex-features'
import type { Bounds } from './hex-viewport'
import { loadTheme, setupTheme, themeValue, themedLayer } from './theme'

const BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const OVERVIEW_SOURCE = 'hexes-overview'
const OVERVIEW_LAYER = 'hexes-overview'
const DETAIL_SOURCE = 'hexes-detail'
const DETAIL_LAYER = 'hexes-detail'
const HEX_FILL_LAYERS = [OVERVIEW_LAYER, DETAIL_LAYER]
const HEX_SELECTED_SOURCE = 'hex-selected'
const HEX_SELECTED_LAYER = 'hex-selected'
const ADDRESS_SOURCE = 'addresses'
const ADDRESS_LAYER = 'addresses'
const ADDRESS_SELECTED_SOURCE = 'address-selected'
const ADDRESS_SELECTED_LAYER = 'address-selected'
const SELECTED_COLOR = themeValue('#111827', '#fff')

// MapLibre 6 finds its worker next to its own module file. After Vite bundles
// the library, that file does not exist, so give MapLibre the emitted URL.
setWorkerUrl(workerUrl)

export function createMap(container: HTMLElement): Promise<MapLibreMap> {
  const theme = loadTheme()
  const map = new MapLibreMap({
    container,
    style: BASEMAP_STYLE,
    globalState: { theme },
    transformStyle: (_, style) => ({ ...style, layers: style.layers.map(themedLayer) }),
    center: [-122.3, 37.78],
    zoom: 10,
    minZoom: 8,
    maxBounds: [
      [-123.8, 36.5],
      [-120.5, 39.3],
    ],
    attributionControl: {
      compact: true,
      customAttribution: '<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>',
    },
  })
  const styleReady = map.once('style.load')
  setupTheme(theme, (next) => {
    void styleReady.then(() => map.setGlobalStateProperty('theme', next))
  })
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  return new Promise((resolve, reject) => {
    // A failed style has no load event. After the style is ready, a missing tile is not fatal.
    const failure = map.on('error', () => reject(new Error('The base map is unavailable.')))
    void styleReady.then(() => {
      failure.unsubscribe()
      resolve(map)
    })
  })
}

// Put the hexes under the basemap labels, so street and place names stay readable.
function firstLabelLayerId(map: MapLibreMap): string | undefined {
  return map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
}

// At zoom 13 a 66 m hexagon is about 9 px wide, so it reads as a shape. Below
// that, the 175 m grid looks the same and costs a quarter of the memory.
export const DETAIL_ZOOM = 13
// At zoom 15 the dots of one block are a few pixels apart. Closer than that,
// the hexagons fade, so the dots carry the color.
export const ADDRESS_ZOOM = 15
const HEX_OPACITY = 0.72
const HEX_OPACITY_UNDER_ADDRESSES = 0.12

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
    paint: {
      'fill-color': fillColor,
      'fill-opacity': [
        'interpolate',
        ['linear'],
        ['zoom'],
        // Small matches need more contrast at city scale. Let streets show through at close range.
        10,
        themeValue(HEX_OPACITY, 0.9),
        ADDRESS_ZOOM - 0.5,
        HEX_OPACITY,
        ADDRESS_ZOOM + 0.5,
        HEX_OPACITY_UNDER_ADDRESSES,
      ],
      'fill-antialias': false,
    },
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
      paint: { 'line-color': SELECTED_COLOR, 'line-width': 2.5 },
    },
    beforeId,
  )
  addAddressLayers(map, fillColor)
}

function addAddressLayers(map: MapLibreMap, fillColor: ExpressionSpecification | string): void {
  map.addSource(ADDRESS_SOURCE, { type: 'geojson', data: emptyCollection() })
  map.addSource(ADDRESS_SELECTED_SOURCE, { type: 'geojson', data: emptyCollection() })
  // A thin gray ring shows each address, also when it matches nothing and its fill is clear.
  map.addLayer({
    id: ADDRESS_LAYER,
    type: 'circle',
    source: ADDRESS_SOURCE,
    minzoom: ADDRESS_ZOOM,
    paint: {
      'circle-color': fillColor,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], ADDRESS_ZOOM, 3, 18, 7],
      'circle-stroke-color': themeValue('#6b7280', '#93a6bd'),
      'circle-stroke-width': 0.75,
    },
  })
  map.addLayer({
    id: ADDRESS_SELECTED_LAYER,
    type: 'circle',
    source: ADDRESS_SELECTED_SOURCE,
    paint: {
      'circle-color': 'rgba(0, 0, 0, 0)',
      'circle-radius': ['interpolate', ['linear'], ['zoom'], ADDRESS_ZOOM, 7, 18, 11],
      'circle-stroke-color': SELECTED_COLOR,
      'circle-stroke-width': 2.5,
    },
  })
}

// Close enough that the address dots show and one block fills the view.
const SEARCH_RESULT_ZOOM = 17

export function flyToPosition(map: MapLibreMap, position: LonLat, offset: [number, number]): void {
  map.flyTo({ center: [position.lon, position.lat], zoom: Math.max(map.getZoom(), SEARCH_RESULT_ZOOM), offset })
}

export function setAddresses(map: MapLibreMap, addresses: FeatureCollection<Point, AddressProperties>): void {
  map.getSource<GeoJSONSource>(ADDRESS_SOURCE)?.setData(addresses)
}

export function setSelectedAddress(map: MapLibreMap, position: LonLat | null): void {
  const selected: FeatureCollection =
    position === null
      ? emptyCollection()
      : {
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} },
          ],
        }
  map.getSource<GeoJSONSource>(ADDRESS_SELECTED_SOURCE)?.setData(selected)
}

export function setDetailHexes(map: MapLibreMap, hexes: FeatureCollection<Polygon, HexProperties>): void {
  map.getSource<GeoJSONSource>(DETAIL_SOURCE)?.setData(hexes)
}

export function setOverviewHexes(map: MapLibreMap, hexes: FeatureCollection<Polygon, HexProperties>): void {
  map.getSource<GeoJSONSource>(OVERVIEW_SOURCE)?.setData(hexes)
}

export function createWorkMarker(): Marker {
  const pin = element('div', { className: 'work-marker', text: 'Work' })
  return new Marker({ element: pin, anchor: 'bottom' })
}

export function setWorkMarker(map: MapLibreMap, marker: Marker, position: LonLat | null): void {
  if (position === null) marker.remove()
  else marker.setLngLat([position.lon, position.lat]).addTo(map)
}

export function viewBounds(map: MapLibreMap): Bounds {
  const bounds = map.getBounds()
  return { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() }
}

export function setMatchColor(map: MapLibreMap, color: ExpressionSpecification | string): void {
  HEX_FILL_LAYERS.forEach((layer) => map.setPaintProperty(layer, 'fill-color', color))
  map.setPaintProperty(ADDRESS_LAYER, 'circle-color', color)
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

export interface ClickHandlers {
  onAddress(chunk: string, index: number): void
  onHex(cell: string | null): void
}

const CLICKABLE_LAYERS = [ADDRESS_LAYER, ...HEX_FILL_LAYERS]

export function onMapClick(map: MapLibreMap, handlers: ClickHandlers): void {
  map.on('click', (event) => {
    const [address] = map.queryRenderedFeatures(event.point, { layers: [ADDRESS_LAYER] })
    const chunk = address?.properties.chunk
    const index = address?.properties.index
    if (typeof chunk === 'string' && typeof index === 'number') {
      handlers.onAddress(chunk, index)
      return
    }
    const [hex] = map.queryRenderedFeatures(event.point, { layers: HEX_FILL_LAYERS })
    const cell = hex?.properties.cell
    handlers.onHex(typeof cell === 'string' ? cell : null)
  })
  CLICKABLE_LAYERS.forEach((layer) => {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = ''
    })
  })
}
