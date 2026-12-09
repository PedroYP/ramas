import city from './geo-city.json';
import { escape as e, icon } from './icons.js';
import './geo-atlas.css';

const WIDTH = 1000;
const HEIGHT = 570;
const metresPerUnit = 111320 / 22000;
const initial = () => ({ zoom:1, x:WIDTH / 2, y:HEIGHT / 2 });
let camera = initial();
const layers = { links:true, districts:true };
let listOpen = false;

const point = ([lon, lat]) => [Math.round((lon * 22000 + 500) * 10) / 10, Math.round((285 - lat * 22000) * 10) / 10];
const line = coordinates => 'M' + coordinates.map(coordinate => point(coordinate).join(' ')).join('L');
function shape(feature) {
  const { type, coordinates } = feature.geometry;
  if (type === 'Polygon') return coordinates.map(ring => line(ring) + 'Z').join('');
  if (type === 'MultiPolygon') return coordinates.flat().map(ring => line(ring) + 'Z').join('');
  if (type === 'MultiLineString') return coordinates.map(line).join('');
  return line(coordinates);
}
const paths = new Map();
const districtPaths = new Map();
let mapLabels = '';
for (const feature of city.features) {
  const { kind, id, name, rotate } = feature.properties;
  if (kind === 'label') {
    const [x,y] = point(feature.geometry.coordinates);
    mapLabels += `<text transform="translate(${x} ${y}) rotate(${rotate})" class="atlas-baselabel">${e(name)}</text>`;
  } else if (kind === 'district') districtPaths.set(id, shape(feature));
  else paths.set(kind, (paths.get(kind) || '') + shape(feature));
}
function layer(kind) {
  return `<path class="atlas-${kind}" d="${paths.get(kind)}"/>`;
}
const base = ['contour','blocks','alley','road','park','water','bridge'].map(layer).join('') + mapLabels;
const position = item => [65 + item.x * 8.8, 49 + item.y * 4.75];
const statusLabels = {alert:'On alert', baseline:'At baseline', suppressed:'Count suppressed', insufficient:'Reference unavailable'};

function node(item, place, selected) {
  const [x, y] = position(item);
  const selectedClass = item.id === selected ? ' selected' : '';
  const tag = (place ? 'place' : item.status) + selectedClass;
  const accessible = item.name + ', ' + (place ? 'shared place' : statusLabels[item.status]);
  const glyph = place ? '<path class="atlas-placepin" d="M0 -9 9 0 0 9 -9 0Z"/><circle r="2" fill="#22403a"/>'
    : '<circle class="atlas-halo" r="17"/><circle class="atlas-marker" r="8"/><circle class="atlas-core" r="2.4"/>';
  return `<g class="atlas-node ${e(tag)}" transform="translate(${x} ${y})" role="button" tabindex="0"
    aria-label="${e(accessible)}" aria-pressed="${item.id === selected}" data-action="sector" data-id="${e(item.id)}">
    <title>${e(accessible)}</title><g class="atlas-symbol"><circle r="20" fill="transparent"/>${glyph}</g>
    <g class="atlas-symbol"><text class="atlas-name" y="${place ? 25 : -24}" text-anchor="middle">${e(item.name)}</text></g></g>`;
}

function network(data, comparison, selected) {
  const groups = comparison ? data.comparison.clusters : data.clusters;
  const features = new Map([...data.sectors, ...data.places].map(item => [item.id,item]));
  const { removeEdge } = data.comparison;
  return data.edges.filter(edge => !comparison || edge.sectorId !== removeEdge.sectorId || edge.placeId !== removeEdge.placeId).map(edge => {
    const s = features.get(edge.sectorId), p = features.get(edge.placeId);
    if (!s || !p) return '';
    const [x1,y1] = position(s), [x2,y2] = position(p);
    const controlX = (x1+x2)/2 + (y2-y1)*.12, controlY=(y1+y2)/2 - Math.abs(x2-x1)*.17;
    const d = `M${x1} ${y1}Q${controlX} ${controlY} ${x2} ${y2}`;
    const cluster = groups.some(g => g.placeId === p.id && g.sectorIds.includes(s.id));
    const active = s.id === selected || p.id === selected;
    return `<g class="atlas-connection ${cluster?'signal':''} ${active?'selected':''}" data-sector="${e(s.id)}" data-place="${e(p.id)}"><title>${e(s.name)} uses ${e(p.name)}</title><path class="edge-casing" d="${d}"/><path class="edge-line" d="${d}"/></g>`;
  }).join('');
}

export function renderAtlas(data, comparison, selected) {
  const boundaries = data.sectors.map(s => `<path class="atlas-boundary ${e(s.status)} ${s.id===selected?'picked':''}" data-geo-pick="${e(s.id)}" d="${districtPaths.get(s.id) || ''}"/>`).join('');
  const marks = data.sectors.map(s=>node(s,false,selected)).join('') + data.places.map(p=>node(p,true,selected)).join('');
  const listed = [...data.sectors,...data.places].map(s=>`<button type="button" data-action="sector" data-id="${e(s.id)}" data-value="list" aria-pressed="${selected===s.id}"><strong>${e(s.name)}</strong><span>${s.status ? e(statusLabels[s.status]) : 'Shared place'}</span></button>`).join('');
  return `<ramas-geo-atlas class="atlas" aria-label="Interactive community atlas">
    <div class="atlas-toolbar"><div class="atlas-area"><span class="atlas-logo">${icon('map',17)}</span><h2>Willow Basin</h2></div>
    <span class="atlas-attribution">Fictional city · ${e(data.week)}</span></div>
    <div class="atlas-viewport" tabindex="0" role="region" aria-label="Willow Basin map. Use the arrow keys to pan, plus and minus to zoom, or Home to reset.">
    <svg class="atlas-svg" viewBox="0 0 1000 570" role="group" aria-label="Weekly sector signals and shared places">
    <rect x="-1000" y="-1000" width="3000" height="2500" class="atlas-ground"/>
    <g aria-hidden="true">${base}</g><g class="atlas-districts" aria-hidden="true">${boundaries}</g>
    <g class="atlas-links" aria-hidden="true">${network(data,comparison,selected)}</g>${marks}</svg>
    <div class="atlas-compass" aria-hidden="true"><b>N</b><svg viewBox="0 0 20 25" width="16" height="20"><path d="M10 1 17 23 10 18 3 23Z" fill="#f7fae8"/><path d="m10 1 0 17 7 5Z" fill="#788f85"/></svg></div>
    <div class="atlas-tools" aria-label="Map controls"><button type="button" data-geo="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-geo="out" aria-label="Zoom out" title="Zoom out">−</button>
    <button type="button" data-geo="fit" aria-label="Fit map" title="Fit map">${icon('refresh',15)}</button></div>
    <div class="atlas-scale" aria-label="Map scale"><i></i><small></small></div></div>
    <div class="atlas-footer"><div class="atlas-legend"><span><i class="atlas-dot"></i>Sector alert</span><span><i class="atlas-diamond"></i>Shared place</span></div>
    <div class="atlas-layer-controls" role="group" aria-label="Map layers"><button type="button" data-geo="links" aria-pressed="${layers.links}">${icon('route',13)} Links</button><button type="button" data-geo="districts" aria-pressed="${layers.districts}">${icon('layers',13)} Sectors</button></div></div>
    <details class="atlas-index" ${listOpen?'open':''}><summary>Browse sectors and places</summary><div>${listed}</div></details></ramas-geo-atlas>`;
}

class GeoAtlas extends HTMLElement {
  connectedCallback() {
    this.view = this.querySelector('.atlas-viewport');
    this.svg = this.querySelector('.atlas-svg');
    this.abort = new AbortController();
    const opts = {signal:this.abort.signal};
    this.addEventListener('click', event => {
      if (this.dragged) { this.dragged=false; event.stopPropagation(); return; }
      // The toggle event is asynchronous; a click inside the list proves it is open
      // before the app repaints, so the list stays open and keeps the focused button.
      if (event.target.closest('.atlas-index > div')) listOpen = true;
      const pick = event.target.closest('[data-geo-pick]')?.dataset.geoPick;
      if (pick) { this.querySelector('.atlas-node[data-id="'+CSS.escape(pick)+'"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true})); return; }
      const action = event.target.closest('[data-geo]')?.dataset.geo;
      if (!action) return;
      if (action === 'fit') camera=initial();
      if (action === 'in' || action === 'out') this.zoom(action === 'in' ? 1.45 : 1/1.45);
      if (action in layers) layers[action] = !layers[action];
      this.update();
    }, opts);
    this.querySelector('details').addEventListener('toggle',e=>{ if(this.isConnected) listOpen=e.target.open; },opts);
    this.view.addEventListener('keydown', event => {
      if (event.target !== this.view) return;
      const step = 70 / camera.zoom;
      switch (event.key) {
        case 'ArrowRight': camera.x+=step; break;
        case 'ArrowLeft': camera.x-=step; break;
        case 'ArrowUp': camera.y-=step; break;
        case 'ArrowDown': camera.y+=step; break;
        case '+': case '=': this.zoom(1.45); break;
        case '-': this.zoom(1/1.45); break;
        case 'Home': camera=initial(); break;
        default: return;
      }
      event.preventDefault(); this.update();
    },opts);
    this.svg.addEventListener('wheel',event => {
      event.preventDefault();
      const world = this.local(event);
      this.zoom(event.deltaY < 0 ? 1.18 : 1/1.18, world.x, world.y); this.update();
    },{...opts,passive:false});
    this.svg.addEventListener('pointerdown',event => {
      if (!event.isPrimary || event.button !== 0) return;
      this.dragged = false;
      this.drag = {x:event.clientX,y:event.clientY,cx:camera.x,cy:camera.y};
    },opts);
    this.svg.addEventListener('pointermove',event => {
      if(!this.drag || !event.isPrimary) return;
      const dx=event.clientX-this.drag.x,dy=event.clientY-this.drag.y;
      if (!this.dragged && Math.hypot(dx,dy) < 5) return;
      this.dragged=true;
      this.svg.setPointerCapture(event.pointerId);
      const scale=this.svg.getScreenCTM().a;
      camera.x=this.drag.cx-dx/scale; camera.y=this.drag.cy-dy/scale;
      this.update();
    },opts);
    const endDrag=()=>{this.drag=null;};
    this.svg.addEventListener('pointerup',endDrag,opts);
    this.svg.addEventListener('pointercancel',endDrag,opts);
    this.svg.addEventListener('pointerleave',e=>{if(!this.svg.hasPointerCapture(e.pointerId))endDrag();},opts);
    this.resize = new ResizeObserver(()=>this.update());
    this.resize.observe(this.svg); this.update();
  }

  disconnectedCallback() { this.abort?.abort(); this.resize?.disconnect(); }
  local(event) {
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(this.svg.getScreenCTM().inverse());
  }
  zoom(factor, anchorX=camera.x,anchorY=camera.y) {
    const before=camera.zoom;
    camera.zoom=Math.min(5,Math.max(1,before*factor));
    camera.x=anchorX+(camera.x-anchorX)*before/camera.zoom;
    camera.y=anchorY+(camera.y-anchorY)*before/camera.zoom;
  }
  update() {
    if (!this.isConnected || !this.svg || !this.svg.clientWidth) return;
    const w=WIDTH/camera.zoom,h=HEIGHT/camera.zoom;
    camera.x=Math.max(w/2,Math.min(WIDTH-w/2,camera.x));
    camera.y=Math.max(h/2,Math.min(HEIGHT-h/2,camera.y));
    this.svg.setAttribute('viewBox',[camera.x-w/2,camera.y-h/2,w,h].join(' '));
    const scale=this.svg.getScreenCTM()?.a;
    if (!scale) return;
    this.svg.style.setProperty('--marker-scale',String(Math.min(1.8,Math.max(.25,.88/scale))));
    this.querySelector('[data-geo="in"]').disabled=camera.zoom>=4.999;
    this.querySelector('[data-geo="out"]').disabled=camera.zoom<=1.001;
    for(const key of Object.keys(layers)) {
      this.querySelector('[data-geo="'+key+'"]').setAttribute('aria-pressed',String(layers[key]));
      this.querySelector('.atlas-'+key).style.display=layers[key]?'':'none';
    }
    const maxDistance=76*metresPerUnit/scale;
    const metres=[10,25,50,100,250,500,1000,2000,5000].filter(n=>n<=maxDistance).at(-1) ?? 10;
    this.querySelector('.atlas-scale i').style.width=(metres*scale/metresPerUnit)+'px';
    this.querySelector('.atlas-scale small').textContent=metres>=1000?(metres/1000)+' km':metres+' m';
  }
}
customElements.define('ramas-geo-atlas', GeoAtlas);
