import { decodeHomes, decodeStreets, decodeTransit, parseCommuteMeta } from './commute-binary'
import { createCommuteEngine, type CommuteData, type CommuteRequest } from './commute-engine'
import { fetchBytes, fetchJson } from './data'
import { gunzipIfNeeded } from './hex-binary'

async function loadColumns(dataFolder: string, name: string): Promise<Uint8Array> {
  return gunzipIfNeeded(await fetchBytes(`${dataFolder}${name}.bin.gz`))
}

async function loadCommuteData(dataFolder: string): Promise<CommuteData> {
  const [json, streets, transit, detail, overview] = await Promise.all([
    fetchJson(`${dataFolder}commute.json`),
    loadColumns(dataFolder, 'commute-streets'),
    loadColumns(dataFolder, 'commute-transit'),
    loadColumns(dataFolder, 'commute-hexes'),
    loadColumns(dataFolder, 'commute-hexes-r9'),
  ])
  const meta = parseCommuteMeta(json)
  return {
    graph: { meta, streets: decodeStreets(meta, streets), transit: decodeTransit(meta, transit) },
    homes: { detail: decodeHomes(detail, meta.detailCount), overview: decodeHomes(overview, meta.overviewCount) },
  }
}

const answer = createCommuteEngine(loadCommuteData)

self.addEventListener('message', (event: MessageEvent<CommuteRequest>) => {
  void answer(event.data).then((response) => {
    if (response !== null) self.postMessage(response)
  })
})
