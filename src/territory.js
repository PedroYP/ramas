// The four syndrome groups the weekly public release reports.
export const SYNDROMES = ['febrile', 'respiratory', 'gastrointestinal', 'rash'];

function isPublicSector(sector) {
  if (!sector || typeof sector.id !== 'string' || typeof sector.name !== 'string') return false;
  if (sector.status === 'suppressed') return sector.count === null && sector.zone === null;
  return ['alert', 'baseline', 'insufficient'].includes(sector.status)
    && Number.isSafeInteger(sector.count) && sector.count >= 5;
}

function validatePublication(value) {
  if (!value || value.synthetic !== true || !SYNDROMES.includes(value.syndrome) ||
      !Array.isArray(value.sectors) || !value.sectors.every(isPublicSector) ||
      !Array.isArray(value.places) || !Array.isArray(value.edges) || !Array.isArray(value.clusters) ||
      !value.comparison?.removeEdge || !Array.isArray(value.comparison.clusters)) {
    throw new Error('The weekly publication is incompatible with this version of Ramas.');
  }
  return value;
}

export function createTerritoryClient({
  fetcher = globalThis.fetch, base = import.meta.env.BASE_URL,
  live = import.meta.env.VITE_RAMAS_LIVE_API === '1' ||
    new URLSearchParams(location.search).get('source') === 'live' ||
    document.querySelector('meta[name="ramas-api"]')?.content === 'same-origin'
} = {}) {
  function parseScenario(data, variant, method) {
    const publication = validatePublication(data?.publication);
    const count = publication.sectors.find(s => s.id === 'lookout')?.count;
    const summary = data?.summary;
    if (data.variant !== variant || summary?.sectorId !== 'lookout' || summary.sectorCount !== count ||
        summary.sharedPlaceCount !== publication.clusters.length || summary.cohortsProcessed !== 8) {
      throw new Error('The scenario result is incompatible with this version of Ramas.');
    }
    return {variant, publication, summary, method};
  }
  async function runScenario(variant) {
    if (!['baseline','repeat-check-in','new-reporter'].includes(variant)) throw new Error('Choose an available scenario.');
    if (live) {
      try {
        const response = await fetcher(base + 'api/scenarios/weekly-signal', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({variant}),
          signal:AbortSignal.timeout(6500), cache:'no-store'
        });
        if (response.ok) return parseScenario(await response.json(),variant,'api');
      } catch { /* The portable build includes native-engine runs of these exact variants. */ }
    }
    const response = await fetcher(base + 'data/scenarios/' + variant + '.json');
    if (!response.ok) throw new Error('This scenario is unavailable. Try reopening the app online.');
    return parseScenario(await response.json(),variant,'recorded');
  }
  async function catalog() {
    function readIndex(data) {
      if (!Array.isArray(data?.releases) || data.releases.some(item =>
        !/^20\d{2}-W\d{2}$/.test(item.week) || !SYNDROMES.includes(item.syndrome))) {
        throw new Error('This report index is unavailable.');
      }
      return data.releases;
    }
    if (live) {
      try {
        const response = await fetcher(base + 'api/publications', {signal:AbortSignal.timeout(1800),cache:'no-store'});
        if (response.ok) return readIndex(await response.json());
      } catch { /* Continue with the portable catalogue. */ }
    }
    const response = await fetcher(base + 'data/archive/index.json');
    if (!response.ok) throw new Error('The weekly report index could not be opened.');
    return readIndex(await response.json());
  }
  async function load(release) {
    if (release && (!/^20\d{2}-W\d{2}$/.test(release.week) || !SYNDROMES.includes(release.syndrome))) {
      throw new Error('Choose a week and syndrome from the report index.');
    }
    const query = release ? '?' + new URLSearchParams({week:release.week, syndrome:release.syndrome}) : '';
    function readRelease(data, source) {
      const result = validatePublication(data);
      if (release && (result.week !== release.week || result.syndrome !== release.syndrome)) {
        throw new Error('The returned publication is for a different week or syndrome.');
      }
      return {...result, source};
    }
    if (live) {
      try {
        const response = await fetcher(base + 'api/publication' + query, {
          headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(1800), cache: 'no-store'
        });
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
          return readRelease(await response.json(),'api');
        }
      } catch { /* Use the packaged release if the live one cannot be read or validated. */ }
    }
    const path = !release || (release.week === '2026-W46' && release.syndrome === 'febrile')
      ? 'data/publication.json' : 'data/archive/' + release.week + '_' + release.syndrome + '.json';
    const bundled = await fetcher(base + path);
    if (!bundled.ok) throw new Error('The sample weekly publication could not be opened.');
    return readRelease(await bundled.json(),'snapshot');
  }
  return { load, runScenario, catalog };
}
