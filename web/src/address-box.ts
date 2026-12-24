import { addressLabel, type AddressIndex } from './address-binary'
import type { ChunkCache, LoadedChunk } from './address-loader'
import { closestHouse, findAddressIndex, suggestAddresses, type StreetEntry, type Suggestion } from './address-search'
import { element } from './dom'
import type { LonLat } from './hex-detail'

export interface AddressSource {
  readonly index: AddressIndex
  readonly chunks: ChunkCache
  loadStreets(): Promise<ReadonlyArray<StreetEntry>>
}

export interface AddressBoxElements {
  readonly form: HTMLFormElement
  readonly input: HTMLInputElement
  readonly suggestions: HTMLDataListElement
  readonly status: HTMLElement
}

export interface FoundAddress {
  readonly chunk: string
  readonly index: number
  readonly label: string
  readonly position: LonLat
}

export type SearchResult =
  | { readonly found: FoundAddress; readonly message: string }
  | { readonly found: null; readonly message: string }

const MAX_SUGGESTIONS = 8

interface Match {
  readonly loaded: LoadedChunk
  readonly index: number
}

async function findSuggestion(source: AddressSource, suggestion: Suggestion): Promise<Match | null> {
  const infos = suggestion.street.chunks.flatMap((position) => source.index.chunks[position] ?? [])
  const loaded = await Promise.all(infos.map((info) => source.chunks.load(info)))
  const matches = loaded.flatMap((chunk) => {
    const index = findAddressIndex(chunk.text, suggestion.street, suggestion.number)
    return index === null ? [] : [{ loaded: chunk, index }]
  })
  return closestHouse(matches, suggestion.number, ({ loaded: chunk, index }) => chunk.text.number[index] ?? '')
}

export async function findAddress(source: AddressSource, text: string): Promise<SearchResult> {
  const [suggestion] = suggestAddresses(await source.loadStreets(), text, 1)
  if (suggestion === undefined) {
    return { found: null, message: 'No street matches. Try the street name and the city.' }
  }
  const match = await findSuggestion(source, suggestion)
  if (match === null) return { found: null, message: `No address found on ${suggestion.street.name}.` }
  const { loaded, index } = match
  const label = addressLabel(loaded.text, index)
  const exact = suggestion.number === null || loaded.text.number[index]?.toUpperCase() === suggestion.number
  const position = { lon: loaded.chunk.lon[index] ?? 0, lat: loaded.chunk.lat[index] ?? 0 }
  return {
    found: { chunk: loaded.chunk.cell, index, label, position },
    message: exact ? '' : `No ${suggestion.number ?? ''} on ${suggestion.street.name}. This is ${label}.`,
  }
}

export function startAddressBox(
  ui: AddressBoxElements,
  source: AddressSource,
  onFound: (address: FoundAddress) => void,
): void {
  const showStatus = (text: string): void => {
    ui.status.textContent = text
    ui.status.hidden = text === ''
  }
  // A slow search must not overwrite the text that the person typed after it.
  let latest = 0
  const fail = (request: number) => (error: unknown): void => {
    if (request === latest) showStatus(`The search failed. ${error instanceof Error ? error.message : ''}`)
  }
  const search = (): void => {
    if (ui.input.value.trim() === '') return
    latest += 1
    const request = latest
    findAddress(source, ui.input.value)
      .then(({ found, message }) => {
        if (request !== latest) return
        showStatus(message)
        if (found !== null) onFound(found)
      })
      .catch(fail(request))
  }
  ui.input.addEventListener('focus', () => void source.loadStreets().catch(fail(latest)), { once: true })
  ui.input.addEventListener('input', (event) => {
    latest += 1
    const request = latest
    showStatus('')
    if (ui.input.value.trim() === '') {
      ui.suggestions.replaceChildren()
      return
    }
    // A pick from the list arrives as an input event that is not typing.
    if (!(event instanceof InputEvent) || event.inputType === 'insertReplacementText') {
      search()
      return
    }
    source
      .loadStreets()
      .then((all) => {
        if (request !== latest) return
        const options = suggestAddresses(all, ui.input.value, MAX_SUGGESTIONS)
        ui.suggestions.replaceChildren(...options.map((option) => element('option', { attributes: { value: option.label } })))
      })
      .catch(fail(request))
  })
  ui.form.addEventListener('submit', (event) => {
    event.preventDefault()
    search()
  })
}
