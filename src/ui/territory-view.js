import { renderAtlas } from './geo-atlas.js';
import '../community-scenario.js';
import './release-picker.js';
import { escape as e, icon } from './icons.js';

const syndromeLabels = { febrile:'Fever', respiratory:'Respiratory', gastrointestinal:'Gastrointestinal', rash:'Rash' };
const statusLabel = { alert:'On alert', baseline:'At baseline', suppressed:'Count suppressed', insufficient:'Reference unavailable' };
const seasonalZones = {
  success:'At or below the 25th percentile',
  safety:'Above the 25th percentile, up to the median',
  alarm:'Above the median, up to the 75th percentile',
  epidemic:'Above the 75th percentile'
};
function inspect(data, picked, comparison) {
  const sector=data.sectors.find(s=>s.id===picked), place=data.places.find(p=>p.id===picked);
  const clusters = comparison ? data.comparison?.clusters || [] : data.clusters;
  const groups = clusters.filter(group=>sector ? group.sectorIds.includes(sector.id) : group.placeId === place?.id);
  const name = sector?.name || place?.name;
  const prefix = sector ? 'Sector' : 'Shared place';
  return `<aside class="panel person-panel"><div class="panel-title compact"><span class="section-label">${icon('pin',15)} Map selection</span></div><div class="inspector-main">
    <p class="micro">${prefix}</p><h2 class="location-name">${e(name)}</h2>
    ${sector?`<span class="badge ${sector.status==='alert'?'ochre':'neutral'}">${icon(sector.status==='suppressed'?'lock':'pulse',14)} ${e(statusLabel[sector.status] || sector.status)}</span>`:''}
    <hr/><h3>${sector?'Weekly report':'Connected sectors'}</h3>
    <p class="body-copy">${sector ? sector.count===null?'This cell’s count is suppressed in the published report.':`<strong>${e(sector.count)}</strong> published reports of ${e((syndromeLabels[data.syndrome] || data.syndrome).toLowerCase())}.` : e(data.edges.filter(edge=>edge.placeId===place?.id && (!comparison || edge.sectorId!==data.comparison?.removeEdge?.sectorId || edge.placeId!==data.comparison?.removeEdge?.placeId)).map(edge=>data.sectors.find(s=>s.id===edge.sectorId)?.name).filter(Boolean).join(' · ') || 'No connected sectors.')}</p>
    ${sector && seasonalZones[sector.zone] ? `<p class="body-copy">${e(seasonalZones[sector.zone])} for this week across five fictional reference seasons.</p>` : ''}
    <h3>Shared-place connection</h3>${groups.length ? groups.map(group=>`<p class="body-copy">${e(group.sectorIds.map(id=>data.sectors.find(s=>s.id===id)?.name || id).join(' and '))} both use ${e(data.places.find(p=>p.id===group.placeId)?.name || group.placeId)}. This connection identifies a place to investigate.</p>`).join(''):'<p class="body-copy">No shared-place cluster appears for this selection.</p>'}
    </div></aside>`;
}

export function renderTerritory(data, picked, comparison) {
  const cut = data.comparison.removeEdge;
  const comparedSector = data.sectors.find(sector => sector.id === cut.sectorId)?.name || cut.sectorId;
  const comparedPlace = data.places.find(place => place.id === cut.placeId)?.name || cut.placeId;
  return `<div class="content-grid">
    <section class="panel atlas-panel">${renderAtlas(data,comparison,picked)}</section>${inspect(data,picked,comparison)}
    <section class="panel edit-panel"><div><span class="section-label">${icon('swap',15)} Explore a change</span><h2>Change the connection</h2><p>Remove the link between ${e(comparedSector)} and ${e(comparedPlace)} in a copy of this report.</p></div>
      <div class="segment" role="group" aria-label="Shared-place connection"><button data-action="comparison" data-id="original" aria-pressed="${!comparison}" class="${!comparison?'selected':''}">${!comparison?icon('check',14):''} Original</button><button data-action="comparison" data-id="removed" aria-pressed="${comparison}" class="${comparison?'selected':''}">${comparison?icon('check',14):''} Link removed</button></div></section>
    <section class="consent-panel"><span class="section-label">${icon('layers',15)} Sector report</span><h2>What health officials see</h2><p>Explore the fields published for this week.</p><button class="light-button" data-action="publication">Inspect weekly release ${icon('arrow',16)}</button></section>
  </div>`;
}

export function renderPublication(data) {
  return `<span class="section-label">${icon('layers',15)} Aggregate data</span><h2 id="dialog-title">Published weekly release</h2><p>Synthetic case data for week ${e(data.week)}. Protected cells omit their counts.</p>
    <div class="table-scroll"><table><caption class="sr-only">Publication by sector, week, syndrome and count</caption><thead><tr><th>Sector</th><th>Week</th><th>Syndrome</th><th>Count</th></tr></thead><tbody>${data.sectors.map(s=>`<tr><th scope="row">${e(s.name)}</th><td>${e(data.week)}</td><td>${e(syndromeLabels[data.syndrome] || data.syndrome)}</td><td>${s.count===null?'Suppressed':e(s.count)}</td></tr>`).join('')}</tbody></table></div>
    <div class="dialog-actions"><button class="primary-button" data-action="close-dialog">Done</button></div>`;
}

const englishDate = new Intl.DateTimeFormat('en', { dateStyle:'long', timeZone:'UTC' });
function formatDate(isoDate) {
  const date = new Date(isoDate + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? isoDate : englishDate.format(date);
}

export function renderHousehold(state, expanded) {
  if (!state) return '';
  return `<section class="panel household"><button class="household-summary" data-action="household" aria-controls="household-body" aria-expanded="${expanded}">
    <span class="title-with-icon"><span class="line-icon">${icon('home',20)}</span><span><strong>Household log</strong><small>Synthetic household · stored on this device</small></span></span>${icon('chevron',20)}</button>
    ${expanded ? `<div id="household-body" class="household-body"><p>Local entries for ${e(formatDate(state.date))}. This household’s week is stored separately from the historical map release.</p>
    ${state.entries.map(entry=>`<div class="household-row"><h3>${e(entry.label)}</h3><div class="symptoms" role="group" aria-label="Symptoms for ${e(entry.label)}">
      <button data-action="symptom" data-id="${e(entry.memberId)}" data-value="well" aria-pressed="${Array.isArray(entry.syndromes) && !entry.syndromes.length}">Feeling well</button>
      ${Object.entries(syndromeLabels).map(([id,label])=>`<button data-action="symptom" data-id="${e(entry.memberId)}" data-value="${id}" aria-pressed="${entry.syndromes?.includes(id)===true}">${label}</button>`).join('')}
      ${Array.isArray(entry.syndromes) ? `<button class="text-button" data-action="clear-member" data-id="${e(entry.memberId)}">Clear entry</button>`:'<span class="micro">No entry</span>'}
    </div></div>`).join('')}
    <div class="household-total"><strong>Local weekly count</strong> · ${state.weekCounts.filter(row=>row.count>0).map(row=>e(syndromeLabels[row.syndrome] || row.syndrome)+' '+e(row.count)).join(' · ') || 'No symptoms logged'}</div></div>` : ''}
  </section>`;
}
