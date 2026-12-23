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

export function themeValue<Value extends string | number>(light: Value, dark: Value): ExpressionSpecification {
  return ['case', ['==', ['global-state', 'theme'], 'dark'], dark, light]
}

// The map keeps the same vector tiles, custom layers and selection in both modes.
export function themedLayer(layer: LayerSpecification): LayerSpecification {
  const { id } = layer
  if (layer.type === 'background') {
    return { ...layer, paint: { ...layer.paint, 'background-color': themeValue('#f2f3f0', '#1e2531') } }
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
        'fill-color': themeValue(color, dark),
        ...(typeof outline === 'string' ? { 'fill-outline-color': themeValue(outline, '#3a4553') } : {}),
      },
    }
  }
  if (layer.type === 'line') {
    const color = layer.paint?.['line-color']
    // Positron uses a zoom expression for freeway interiors. A zoom expression cannot nest inside a case.
    const light = typeof color === 'string' ? color : '#fff'
    return { ...layer, paint: { ...layer.paint, 'line-color': themeValue(light, darkLine(id)) } }
  }
  if (layer.type === 'symbol' && typeof layer.paint?.['text-color'] === 'string') {
    const width = layer.paint['text-halo-width']
    const blur = layer.paint['text-halo-blur']
    const halo = layer.paint['text-halo-color']
    return {
      ...layer,
      paint: {
        ...layer.paint,
        'text-color': themeValue(layer.paint['text-color'], darkLabel(id)),
        'text-halo-width': themeValue(typeof width === 'number' ? width : 0, 1.5),
        'text-halo-blur': themeValue(typeof blur === 'number' ? blur : 0, 0.25),
        'text-halo-color': themeValue(typeof halo === 'string' ? halo : 'rgba(0,0,0,0)', '#0b1220'),
      },
    }
  }
  return layer
}

function darkFill(id: string): string {
  if (id === 'water') return '#080f1c'
  if (id === 'park' || id === 'landcover_wood') return '#192d2d'
  if (id === 'building') return '#2d3848'
  return '#232b36'
}

function darkLine(id: string): string {
  if (id.startsWith('boundary')) return 'rgba(138, 167, 200, 0.16)'
  if (id === 'waterway' || id.endsWith('_casing')) return '#141d29'
  if (id.endsWith('_inner')) return '#475468'
  return '#323e4e'
}

function darkLabel(id: string): string {
  if (id.startsWith('water')) return '#91a7c4'
  if (id === 'label_village' || id === 'label_other') return '#b5c0d1'
  return id.startsWith('label_') ? '#f1f5fc' : '#d1dceb'
}
