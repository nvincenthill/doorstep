import type { ExpressionSpecification, LayerSpecification } from '@maplibre/maplibre-gl-style-spec'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'doorstep-theme'

export function loadTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Private browsers can block storage. The current tab still uses the choice.
  }
}

export function setupTheme(theme: Theme, onChange: (next: Theme) => void): void {
  const options = document.querySelectorAll<HTMLInputElement>('input[name="theme"]')
  document.documentElement.dataset.theme = theme
  options.forEach((option) => {
    option.checked = option.value === theme
    option.addEventListener('change', () => {
      const next = option.value === 'light' ? 'light' : 'dark'
      document.documentElement.dataset.theme = next
      saveTheme(next)
      onChange(next)
    })
  })
}

export function themeColor(light: string, dark: string): ExpressionSpecification {
  return ['case', ['==', ['global-state', 'theme'], 'dark'], dark, light]
}

// The map keeps the same vector tiles, custom layers and selection in both modes.
export function themedLayer(layer: LayerSpecification): LayerSpecification {
  const { id } = layer
  if (layer.type === 'background') {
    return { ...layer, paint: { ...layer.paint, 'background-color': themeColor('#f2f3f0', '#212c3b') } }
  }
  if (layer.type === 'fill') {
    const dark = darkFill(id)
    const paint = layer.paint
    const color = paint?.['fill-color']
    if (typeof color !== 'string') return layer
    const outline = paint?.['fill-outline-color']
    return {
      ...layer,
      paint: {
        ...paint,
        'fill-color': themeColor(color, dark),
        ...(typeof outline === 'string' ? { 'fill-outline-color': themeColor(outline, '#384556') } : {}),
      },
    }
  }
  if (layer.type === 'line') {
    const color = layer.paint?.['line-color']
    // Positron uses a zoom expression for freeway interiors. A zoom expression cannot nest inside a case.
    const light = typeof color === 'string' ? color : '#fff'
    return { ...layer, paint: { ...layer.paint, 'line-color': themeColor(light, darkLine(id)) } }
  }
  if (layer.type === 'symbol' && typeof layer.paint?.['text-color'] === 'string') {
    const label = id.startsWith('label_') ? '#f1f5fc' : '#b1c3db'
    const halo = layer.paint['text-halo-color']
    return {
      ...layer,
      paint: {
        ...layer.paint,
        'text-color': themeColor(layer.paint['text-color'], label),
        'text-halo-color': themeColor(typeof halo === 'string' ? halo : 'rgba(0,0,0,0)', '#101926'),
      },
    }
  }
  return layer
}

function darkFill(id: string): string {
  if (id === 'water') return '#101a29'
  if (id === 'park' || id === 'landcover_wood') return '#20363a'
  if (id === 'building') return '#303d4e'
  return '#263243'
}

function darkLine(id: string): string {
  if (id === 'waterway' || id.endsWith('_casing')) return '#172333'
  if (id.endsWith('_inner') || id.startsWith('boundary')) return '#536477'
  return '#374658'
}
