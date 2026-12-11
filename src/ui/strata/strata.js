// Five stacked layers of the same Relate graph, in 3D. The view opens from
// directly above, where it matches the 2D family graph, then the layers separate
// to reveal the history, the disease ontology and the rules underneath.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';
import { categoryOf, stageLayout } from '../stage/graph-stage.js';
import { RULES as RULE_CATALOG } from '../../family/catalog.js';
import { ADVICE } from '../../family/care-catalog.js';

const COLORS = {
  bio:0x2ef2d0, adoptive:0x7f9bb4, partner:0xc4b5ff, cardio:0xff3dcb, onco:0xff8a5c, metabolic:0x8b6cff,
  onto:0x8b6cff, rule:0xffc447, signal:0xb6ff3b, slate:0x5b6b73, white:0xffffff,
};
const LAYERS = [
  {title:'1 · Family', detail:'PARENT_OF · PARTNER_OF', color:COLORS.bio},
  {title:'2 · Recorded history', detail:'REPORTED_HISTORY · OF', color:COLORS.cardio},
  {title:'3 · Disease ontology', detail:'IS_A · PREDISPOSES_TO · RISK_FACTOR_FOR', color:COLORS.onto},
  {title:'4 · Rules and guidelines', detail:'COUNTS · TRIGGERED_BY · CITES', color:COLORS.rule},
  {title:'5 · Care', detail:'HELPS_WITH · FOLLOWS · FROM', color:COLORS.signal},
];
const SPREAD = [0, -5.6, -11.2, -16.8, -22.4];
// Lower layers are wider: they hold more nodes and sit farther from the camera.
// These are minimums: a plane grows with what it holds (a large family, a long catalog).
const SIZES = [[16, 11], [18, 12.2], [20, 13.4], [22, 15], [24, 9]];
const OVERVIEW = {position:[22.5, 3, 31], target:[2.4, -11.4, 0]};
// Room between neighbours, in plane units: people in a row, generations, and catalog nodes.
const GAP = {person:1.7, generation:2.9, condition:1.45, rule:2.3, guideline:1.9};
const SHORT_GUIDE = {
  'fh-contact-v1':'CDC cascade', 'cdc-tier1':'CDC Tier 1', 'nice-cg71':'NICE CG71', 'acc-aha-2019':'ACC/AHA 2019',
  'usmstf-2017':'USMSTF 2017', 'uspstf-brca-2019':'USPSTF 2019', 'fhs7-2009':'FHS-7', 'amsterdam-ii-1999':'Vasen 1999',
  'ada-2026-s2':'ADA 2026', 'genereviews-hboc':'GeneReviews HBOC', 'genereviews-lynch':'GeneReviews Lynch',
};
const SHORT_RULE = {
  'ascvd-premature-fdr':'Early heart disease', 'crc-fdr':'Colorectal cancer in family', 'hboc-fhs7':'Breast cancer check (FHS-7)',
  'lynch-amsterdam-ii':'Lynch pattern (Amsterdam II)', 't2d-fdr':'Diabetes test', 'cascade-fh':'Tell relatives: FH',
  'cascade-hboc':'Tell relatives: HBOC', 'cascade-lynch':'Tell relatives: Lynch',
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// The care layer shows the selected person's top cards, not all 35, so it stays readable.
const CARE_SHOWN = 6;
const adviceById = new Map(ADVICE.map(item => [item.id, item]));
const shortTitle = text => text.length > 30 ? text.slice(0, 29).replace(/\s+\S*$/, '') + '…' : text;

function label(text, className = 'strata-node') {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  return new CSS2DObject(element);
}

function glowSprite(color, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map:new THREE.CanvasTexture(canvas), color, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

function tube(points, color, radius = 0.035, opacity = 0.85) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 10), radius, 6, false),
    new THREE.MeshBasicMaterial({color, transparent:true, opacity}));
  mesh.userData.curve = curve;
  return mesh;
}

function dashed(points, color) {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineDashedMaterial({color, dashSize:0.18, gapSize:0.14, transparent:true, opacity:0.8}));
  line.computeLineDistances();
  return line;
}

export function mountStrata(host, initial) {
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('WebGL unavailable');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const labels = new CSS2DRenderer();
  // CSS2DRenderer gives each label a z-index by depth; a z-index on the layer itself keeps
  // those values inside it, so menus, popovers and the expanded panel stay on top.
  Object.assign(labels.domElement.style, {position:'absolute', inset:'0', pointerEvents:'none', zIndex:'0'});
  host.append(labels.domElement);
  const tools = document.createElement('div');
  tools.className = 'strata-tools';
  tools.innerHTML = `<div class="strata-views" role="group" aria-label="Show a layer">
      <button type="button" data-strata-view="all" aria-pressed="true">All layers</button>
      ${LAYERS.map((layer, index) => `<button type="button" data-strata-view="${index}" aria-pressed="false">${layer.title.replace(' · ', ' ')}</button>`).join('')}
    </div>
    <button type="button" data-strata-action="reset">Reset view</button>
    <p class="strata-hint">Drag to rotate · right-drag or two fingers to move · scroll zooms where you point · click any node to learn about it</p>`;
  host.append(tools);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050a08, 0.018);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = 4;
  controls.maxDistance = 70;
  controls.minPolarAngle = 0.02;
  controls.maxPolarAngle = 1.32;
  let composer = null;
  if (!coarse) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.18));
    composer.addPass(new OutputPass());
  }
  const render = () => {
    if (composer) composer.render(); else renderer.render(scene, camera);
    labels.render(scene, camera);
    declutter();
  };
  controls.addEventListener('change', render);

  const planes = [];
  const world = new THREE.Group();
  scene.add(world);
  let sizes = SIZES.map(size => [...size]);
  // Grid, glass and rim of one plane, rebuilt when its size changes.
  function shapePlane(index) {
    const group = planes[index];
    const color = LAYERS[index].color;
    const [w, h] = sizes[index];
    for (const old of group.userData.surface || []) {
      old.geometry.dispose();
      old.material.dispose();
      group.remove(old);
    }
    const grid = new THREE.GridHelper(w, Math.round(w), color, color);
    grid.material.transparent = true;
    grid.material.opacity = 0.07;
    // GridHelper is square; squash it to the plane's depth so it never spills past the rim.
    grid.scale.z = h / w;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.035, side:THREE.DoubleSide, depthWrite:false}));
    glass.rotation.x = -Math.PI / 2;
    const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-w / 2, 0, -h / 2), new THREE.Vector3(w / 2, 0, -h / 2), new THREE.Vector3(w / 2, 0, h / 2), new THREE.Vector3(-w / 2, 0, h / 2)]),
    new THREE.LineBasicMaterial({color, transparent:true, opacity:0.35}));
    group.add(grid, glass, rim);
    group.userData.surface = [grid, glass, rim];
    // Back-right corner: from the default camera it falls on the empty right side of the view.
    group.userData.title.position.set(w / 2 + 0.2, 0.05, -h / 2);
    group.userData.chrome = [grid, glass, rim, group.userData.title];
  }
  // The overview pulls back as the widest plane grows.
  function overview() {
    const reach = Math.max(1, ...sizes.map(([w]) => w / 24));
    const position = OVERVIEW.position.map((value, i) => OVERVIEW.target[i] + (value - OVERVIEW.target[i]) * reach);
    return {position, target:OVERVIEW.target, reach};
  }
  for (const [index, layer] of LAYERS.entries()) {
    const group = new THREE.Group();
    const title = label(layer.title, 'strata-label');
    const detail = document.createElement('small');
    detail.textContent = layer.detail;
    title.element.append(detail);
    title.center.set(0, 0.5);
    title.element.style.pointerEvents = 'auto';
    title.element.setAttribute('role', 'button');
    title.element.tabIndex = 0;
    title.element.title = 'Show this layer and what it means';
    title.element.addEventListener('click', () => { setView(index); pick({kind:'layer', id:String(index + 1)}); });
    title.element.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); title.element.click(); } });
    group.add(title);
    group.userData.title = title;
    const content = new THREE.Group();
    group.add(content);
    group.userData.content = content;
    world.add(group);
    planes.push(group);
    shapePlane(index);
  }

  let data = initial;
  let spread = 0;
  let positions = new Map();
  let trace = null;
  const disposables = [];

  function clear() {
    for (const plane of planes) {
      const content = plane.userData.content;
      for (const child of [...content.children]) {
        child.traverse(node => {
          node.geometry?.dispose?.();
          if (node.material) { node.material.map?.dispose?.(); node.material.dispose?.(); }
          if (node.isCSS2DObject) node.element.remove();
        });
        content.remove(child);
      }
    }
  }

  // Every node keeps its plane index and local position so links can follow the layers as they separate.
  function place(id, layer, x, z) {
    positions.set(id, {layer, local:new THREE.Vector3(x, 0, z)});
  }
  function worldOf(id) {
    const item = positions.get(id);
    return item ? item.local.clone().setY(SPREAD[item.layer] * spread) : null;
  }

  function build() {
    clear();
    positions = new Map();
    const {state, layers} = data;
    if (!state) return;
    const {centers, width, height} = stageLayout(state);
    // People keep the 2D layout, stretched so neighbours never touch: a large family
    // gets a wider plane, never squeezed orbs. Generations also get their own depth.
    const sx = Math.max(13.5 / width, GAP.person / 170), sz = Math.max(8.6 / height, GAP.generation / 175);
    const toPlane = ([x, y]) => [(x - width / 2) * sx, (y - height / 2) * sz];
    const next = [[Math.max(SIZES[0][0], width * sx + 2.5), Math.max(SIZES[0][1], height * sz + 2.4)]];
    next[1] = [Math.max(SIZES[1][0], next[0][0] + 2), Math.max(SIZES[1][1], next[0][1] + 1.2)];
    // Layer 1: people and parentage.
    for (const person of state.people) {
      const [x, z] = toPlane(centers[person.id]);
      place('p:' + person.id, 0, x, z);
    }
    // Layer 2: each recorded history entry sits under the person who has it.
    const history = (state.observations || []).filter(item => !item.privateRequest);
    const perPerson = new Map();
    for (const item of history) {
      const count = perPerson.get(item.personId) || 0;
      perPerson.set(item.personId, count + 1);
      const [x, z] = toPlane(centers[item.personId]);
      place('o:' + item.id, 1, x + count * 0.55, z + 0.35);
    }
    // Layer 3: the condition catalog, syndromes and groups in front.
    const conditions = layers?.conditions || [];
    const front = conditions.filter(item => item.kind !== 'disease');
    const back = conditions.filter(item => item.kind === 'disease')
      .sort((a, b) => categoryOf(a.id).localeCompare(categoryOf(b.id)) || a.id.localeCompare(b.id));
    // Diseases take three staggered rows, so a long name has three neighbours' width to itself.
    const backSpan = Math.max(0, back.length - 1) * GAP.condition;
    front.forEach((item, i) => place('c:' + item.id, 2, -6 + i * (12 / Math.max(1, front.length - 1)), -4.4));
    back.forEach((item, i) => place('c:' + item.id, 2, -backSpan / 2 + i * GAP.condition, 0.2 + (i % 3) * 2.3));
    next[2] = [Math.max(SIZES[2][0], backSpan + 5), SIZES[2][1]];
    // Layer 4: rules in front, the guidelines they cite behind, each in two staggered rows.
    const rules = layers?.rules || [];
    const ruleSpan = Math.max(0, rules.length - 1) * GAP.rule;
    rules.forEach((item, i) => place('r:' + item.rule.id, 3, -ruleSpan / 2 + i * GAP.rule, i % 2 ? -2.3 : -4.9));
    const guidelines = [...new Map(rules.flatMap(item => item.guidelines).map(g => [g.id, g])).values()];
    const guideSpan = Math.max(0, guidelines.length - 1) * GAP.guideline;
    guidelines.forEach((item, i) => place('g:' + item.id, 3, -guideSpan / 2 + i * GAP.guideline, i % 2 ? 4.5 : 1.9));
    next[3] = [Math.max(SIZES[3][0], Math.max(ruleSpan, guideSpan) + 5), SIZES[3][1]];
    next[4] = SIZES[4];
    next.forEach((size, index) => {
      if (size[0] === sizes[index][0] && size[1] === sizes[index][1]) return;
      sizes[index] = [...size];
      shapePlane(index);
    });
    scene.fog.density = 0.018 / overview().reach;
    controls.maxDistance = 70 * overview().reach;
    // Layer 5: the selected person's top care cards, in rank order.
    const cards = careCards();
    // Two staggered rows, so neighbouring titles do not run into each other.
    cards.forEach((item, i) => place('a:' + item.id, 4, cards.length === 1 ? 0 : -9 + i * (18 / (cards.length - 1)), i % 2 ? -1.9 : 1.5));

    // ids: the nodes an object belongs to, for dimming; pick: what a click on it opens.
    // Pickable meshes get a larger invisible sphere, so small nodes are easy to hit;
    // pickable labels take clicks too.
    const add = (layer, object, ids = [], target = null) => {
      object.userData.ids = ids;
      if (target && object.isCSS2DObject) {
        object.element.classList.add('pickable');
        object.element.addEventListener('click', () => choose(target));
      } else if (target) {
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({visible:false}));
        hit.position.copy(object.position);
        hit.userData.pick = target;
        hit.userData.ids = ids;
        planes[layer].userData.content.add(hit);
      }
      planes[layer].userData.content.add(object);
    };
    // Label what the reader can act on: recorded conditions, syndromes, rules and, while
    // a signal is traced, the conditions and guidelines it passes through.
    const recorded = new Set(history.map(item => item.condition));
    const traced = new Set((data.signal?.evidence || []).flatMap(item => item.ontology));
    const cited = new Set((rules.find(item => item.rule.id === data.signal?.id)?.guidelines || []).map(g => g.id));
    const highlight = new Set(data.signal?.evidence?.map(item => item.relative) || []);
    for (const person of state.people) {
      const id = 'p:' + person.id;
      const {local} = positions.get(id);
      const index = person.id === state.profile;
      const color = person.id === data.selected ? COLORS.white : index ? COLORS.bio : highlight.has(person.id) ? COLORS.rule : COLORS.bio;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(index ? 0.32 : 0.26, 24, 16),
        new THREE.MeshBasicMaterial({color}));
      orb.position.copy(local);
      orb.userData.person = person.id;
      add(0, orb, [id], {kind:'person', id:person.id});
      const halo = glowSprite(color, index ? 1.05 : 0.8);
      halo.position.copy(local);
      add(0, halo, [id]);
      const tag = label(person.name, 'strata-node' + (highlight.size && !highlight.has(person.id) && person.id !== data.selected ? ' dim' : ''));
      tag.position.copy(local);
      tag.userData.radius = index ? 0.32 : 0.26;
      tag.userData.rank = person.id === data.selected ? 100 : index ? 90 : highlight.has(person.id) ? 80
        : history.some(item => item.personId === person.id) ? 50 : 30;
      add(0, tag, [id], {kind:'person', id:person.id});
    }
    for (const edge of state.edges) {
      const a = positions.get('p:' + edge.parent).local, b = positions.get('p:' + edge.child).local;
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.25, 0));
      add(0, edge.kind === 'biological' ? tube([a, mid, b], COLORS.bio, 0.03, 0.7) : dashed([a, mid, b], COLORS.adoptive), ['p:' + edge.parent, 'p:' + edge.child]);
    }
    for (const {left, right} of state.partners || []) {
      const a = positions.get('p:' + left).local, b = positions.get('p:' + right).local;
      add(0, dashed([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.35, 0)), b], COLORS.partner), ['p:' + left, 'p:' + right]);
    }
    for (const item of history) {
      const {local} = positions.get('o:' + item.id);
      const color = COLORS[categoryOf(item.condition)];
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({color}));
      gem.position.copy(local);
      add(1, gem, ['o:' + item.id], {kind:'condition', id:item.condition});
      const glow = glowSprite(color, 0.6);
      glow.position.copy(local);
      add(1, glow, ['o:' + item.id]);
      const tag = label((item.onsetAge != null ? item.onsetAge + ' · ' : '') + (conditions.find(c => c.id === item.condition)?.label || item.condition), 'strata-node small');
      tag.position.copy(local);
      tag.userData.radius = 0.2;
      tag.userData.rank = 45;
      add(1, tag, ['o:' + item.id], {kind:'condition', id:item.condition});
    }
    for (const item of conditions) {
      const {local} = positions.get('c:' + item.id);
      const color = item.kind === 'disease' ? COLORS[categoryOf(item.id)] : COLORS.onto;
      const node = new THREE.Mesh(item.kind === 'disease' ? new THREE.SphereGeometry(0.17, 16, 12) : new THREE.IcosahedronGeometry(0.3),
        new THREE.MeshBasicMaterial({color, wireframe:item.kind !== 'disease'}));
      node.position.copy(local);
      add(2, node, ['c:' + item.id], {kind:'condition', id:item.id});
      {
        const essential = item.kind !== 'disease' || recorded.has(item.id) || traced.has(item.id);
        const tag = label(item.label.replace('Hereditary breast and ovarian cancer syndrome', 'HBOC syndrome')
          .replace('Atherosclerotic cardiovascular disease', 'ASCVD'), 'strata-node small' + (traced.size && !traced.has(item.id) ? ' dim' : '') + (essential ? '' : ' extra'));
        tag.position.copy(local);
        tag.userData.radius = item.kind === 'disease' ? 0.17 : 0.3;
        tag.userData.rank = traced.has(item.id) ? 80 : item.kind !== 'disease' ? 60 : recorded.has(item.id) ? 50 : 30;
        add(2, tag, ['c:' + item.id], {kind:'condition', id:item.id});
      }
      for (const link of item.links) {
        const target = positions.get('c:' + link.to);
        if (!target) continue;
        const mid = local.clone().lerp(target.local, 0.5).add(new THREE.Vector3(0, 0.6, 0));
        // Risk factors are weaker links than causes: a dashed amber line.
        add(2, link.type === 'RISK_FACTOR_FOR' ? dashed([local, mid, target.local], COLORS.rule)
          : tube([local, mid, target.local], COLORS.onto, link.type === 'IS_A' ? 0.03 : 0.018, 0.55), ['c:' + item.id, 'c:' + link.to]);
      }
    }
    for (const item of rules) {
      const {local} = positions.get('r:' + item.rule.id);
      const cascade = item.rule.tier === 'cascade';
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), new THREE.MeshBasicMaterial({color:cascade ? COLORS.bio : COLORS.rule}));
      node.position.copy(local);
      add(3, node, ['r:' + item.rule.id], {kind:'rule', id:item.rule.id});
      const tag = label(SHORT_RULE[item.rule.id] || item.rule.id, 'strata-node small');
      tag.position.copy(local);
      tag.userData.radius = 0.25;
      tag.userData.rank = item.rule.id === data.signal?.id ? 85 : 55;
      add(3, tag, ['r:' + item.rule.id], {kind:'rule', id:item.rule.id});
      for (const guideline of item.guidelines) {
        const target = positions.get('g:' + guideline.id).local;
        add(3, tube([local, local.clone().lerp(target, 0.5).add(new THREE.Vector3(0, 0.3, 0)), target], COLORS.rule, 0.012, 0.35), ['r:' + item.rule.id, 'g:' + guideline.id]);
      }
    }
    for (const item of guidelines) {
      const {local} = positions.get('g:' + item.id);
      const node = glowSprite(COLORS.rule, 0.5);
      node.position.copy(local);
      add(3, node, ['g:' + item.id], {kind:'guideline', id:item.id});
      {
        const tag = label(SHORT_GUIDE[item.id] || item.id, 'strata-node small' + (cited.has(item.id) ? '' : ' extra'));
        tag.position.copy(local);
        tag.userData.radius = 0.2;
        tag.userData.rank = cited.has(item.id) ? 75 : 40;
        add(3, tag, ['g:' + item.id], {kind:'guideline', id:item.id});
      }
    }
    const tracedCare = data.activeCare;
    for (const item of cards) {
      const {local} = positions.get('a:' + item.id);
      const color = item.id === tracedCare ? COLORS.white : COLORS.signal;
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.62), new THREE.MeshBasicMaterial({color}));
      node.position.copy(local);
      add(4, node, ['a:' + item.id], {kind:'advice', id:item.id});
      const glow = glowSprite(color, 0.9);
      glow.position.copy(local);
      add(4, glow, ['a:' + item.id]);
      const tag = label(shortTitle(item.title), 'strata-node small care' + (tracedCare && item.id !== tracedCare ? ' dim' : ''));
      tag.element.title = item.title + ' · ' + item.basisLabel;
      tag.position.copy(local);
      tag.userData.radius = 0.4;
      tag.userData.rank = item.id === tracedCare ? 90 : 50;
      add(4, tag, ['a:' + item.id], {kind:'advice', id:item.id});
    }
    rebuildBeams();
  }
  function careCards() {
    const care = data.care?.subject === data.selected ? data.care.cards : [];
    const shown = care.slice(0, CARE_SHOWN);
    const active = care.find(item => item.id === data.activeCare);
    if (active && !shown.includes(active)) shown[shown.length - 1] = active;
    return shown;
  }
  // The path that brought a card to the selected person, top to bottom of the graph:
  // the card, then the rule or condition that leads to it, down to the person.
  function careChain() {
    const card = careCards().find(item => item.id === data.activeCare);
    const advice = card && adviceById.get(card.id);
    if (!advice) return null;
    const chain = ['a:' + card.id];
    const conditions = new Map((data.layers?.conditions || []).map(item => [item.id, item]));
    const up = id => { const seen = new Set([id]); let level = [id];
      for (let i = 0; i < 2; i++) level = level.flatMap(c => (conditions.get(c)?.links || []).filter(l => l.type === 'IS_A').map(l => l.to)).filter(c => !seen.has(c) && seen.add(c));
      return seen; };
    const helps = advice.conditions.map(item => item.id);
    const reaches = condition => helps.find(target => up(condition).has(target));
    const history = (data.state.observations || []).filter(item => !item.privateRequest);
    const selected = data.selected;
    const signals = data.signals?.subject === selected ? data.signals.signals.filter(item => item.verdict === 'signal') : [];
    const signal = signals.find(item => advice.followsRules.includes(item.id))
      || signals.find(item => ruleCounts(item.id).some(condition => reaches(condition)));
    if (card.basis === 'diagnosis') {
      const own = history.find(item => item.personId === selected && reaches(item.condition));
      if (own) return [...chain, 'c:' + reaches(own.condition), ...(reaches(own.condition) !== own.condition ? ['c:' + own.condition] : []), 'o:' + own.id, 'p:' + selected];
      const index = data.state.evidence;
      if (selected === data.state.profile && index?.confirmed && helps.includes(index.conditionId)) return [...chain, 'c:' + index.conditionId, 'p:' + selected];
    }
    if (signal && (card.basis === 'family' || card.basis === 'risk')) {
      const item = (signal.evidence || []).find(entry => !entry.self);
      if (item) return [...chain, 'r:' + signal.id, ...[...item.ontology].reverse().map(id => 'c:' + id), 'o:' + item.observation,
        'p:' + item.relative, ...[...item.path].reverse().slice(1).map(id => 'p:' + id)];
      return [...chain, 'r:' + signal.id, 'p:' + selected];
    }
    const cascade = advice.followsRules.find(rule => rule.startsWith('cascade-'));
    if (cascade && data.state.evidence?.confirmed) return [...chain, 'r:' + cascade, 'c:' + data.state.evidence.conditionId, 'p:' + data.state.profile, ...(selected !== data.state.profile ? ['p:' + selected] : [])];
    if (card.basis === 'risk') {
      for (const own of history.filter(item => item.personId === selected)) {
        for (const factor of up(own.condition)) {
          const link = (conditions.get(factor)?.links || []).find(l => l.type === 'RISK_FACTOR_FOR' && helps.includes(l.to));
          if (link) return [...chain, 'c:' + link.to, 'c:' + factor, ...(factor !== own.condition ? ['c:' + own.condition] : []), 'o:' + own.id, 'p:' + selected];
        }
      }
    }
    if (card.basis === 'relative') {
      const near = new Set((data.state.edges || []).flatMap(edge => edge.kind !== 'biological' ? [] : edge.child === selected ? [edge.parent] : edge.parent === selected ? [edge.child] : []));
      const theirs = history.find(item => near.has(item.personId) && reaches(item.condition));
      if (theirs) return [...chain, 'c:' + reaches(theirs.condition), 'o:' + theirs.id, 'p:' + theirs.personId, 'p:' + selected];
    }
    return chain;
  }

  // Links between layers are rebuilt as the planes move.
  const beams = new THREE.Group();
  scene.add(beams);
  function rebuildBeams() {
    for (const child of [...beams.children]) { child.geometry.dispose(); child.material.dispose(); beams.remove(child); }
    if (spread < 0.05 || !data.state) return;
    const segment = (from, to, color, opacity = 0.32) => {
      const a = worldOf(from), b = worldOf(to);
      if (!a || !b) return;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
        new THREE.LineBasicMaterial({color, transparent:true, opacity}));
      line.userData.ids = [from, to];
      beams.add(line);
    };
    for (const item of data.state.observations || []) {
      if (item.privateRequest) continue;
      segment('p:' + item.personId, 'o:' + item.id, COLORS.cardio);
      segment('o:' + item.id, 'c:' + item.condition, COLORS.cardio, 0.22);
    }
    for (const item of data.layers?.rules || []) {
      for (const condition of (data.layers.conditions || []).filter(c => c.id && ruleCounts(item.rule.id).includes(c.id))) {
        segment('r:' + item.rule.id, 'c:' + condition.id, COLORS.rule, 0.18);
      }
    }
    // HELPS_WITH to the ontology and FOLLOWS to the rules, for the cards on show.
    for (const item of careCards()) {
      const advice = adviceById.get(item.id);
      for (const link of advice?.conditions || []) segment('a:' + item.id, 'c:' + link.id, COLORS.signal, 0.2);
      for (const rule of advice?.followsRules || []) segment('a:' + item.id, 'r:' + rule, COLORS.signal, 0.28);
    }
  }
  // COUNTS and TRIGGERED_BY come from the same catalog that seeds the store.
  const ruleCounts = id => {
    const rule = RULE_CATALOG.find(item => item.id === id);
    return rule ? [...rule.counts, ...(rule.triggeredBy ? [rule.triggeredBy] : [])] : [];
  };

  function applySpread() {
    planes.forEach((plane, index) => { plane.position.y = SPREAD[index] * spread; });
    rebuildBeams();
    applyFade();
  }

  // Emphasis: a focused layer stays bright and the others fade; while a signal is
  // traced, only the nodes on its chain keep full strength.
  let view = 'all';
  function protagonists() {
    const signal = data.signal;
    const focus = new Set();
    const care = careChain();
    if (care) { for (const id of care) focus.add(id); return focus; }
    if (!signal?.evidence?.length) return focus;
    focus.add('r:' + signal.id);
    for (const item of signal.evidence) {
      for (const id of item.ontology || []) focus.add('c:' + id);
      if (item.observation) focus.add('o:' + item.observation);
      if (item.relative) focus.add('p:' + item.relative);
      for (const id of item.path || []) focus.add('p:' + id);
    }
    for (const guideline of (data.layers?.rules || []).find(entry => entry.rule.id === signal.id)?.guidelines || []) focus.add('g:' + guideline.id);
    if (data.selected) focus.add('p:' + data.selected);
    return focus;
  }
  function fade(object, factor) {
    if (object.isCSS2DObject) {
      object.element.style.opacity = String(factor);
      object.element.classList.toggle('faded', factor < 0.5);
      return;
    }
    object.traverse(node => {
      const material = node.material;
      if (!material) return;
      if (material.userData.base === undefined) material.userData.base = material.opacity;
      if (!material.transparent) { material.transparent = true; material.needsUpdate = true; }
      material.opacity = material.userData.base * factor;
    });
  }
  function applyFade() {
    const focus = protagonists();
    const strength = ids => !focus.size || !ids?.length || ids.every(id => focus.has(id)) ? 1 : 0.13;
    planes.forEach((plane, index) => {
      const layer = view === 'all' || view === index ? 1 : 0.12;
      for (const object of plane.userData.chrome) fade(object, layer);
      for (const child of plane.userData.content.children) fade(child, layer * strength(child.userData.ids));
    });
    for (const beam of beams.children) fade(beam, (view === 'all' ? 1 : 0.15) * strength(beam.userData.ids));
    render();
  }
  // Height above a plane at which the whole plane fits the view, seen from straight above.
  function topDistance(index) {
    const [w, h] = sizes[index];
    const span = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(h * 1.18 / span, (w + 9) * 1.08 / (span * camera.aspect));
  }
  function markView() {
    for (const button of tools.querySelectorAll('[data-strata-view]')) button.setAttribute('aria-pressed', String(button.dataset.strataView === String(view)));
    planes.forEach((plane, index) => { plane.visible = view === 'all' || view === index; });
    beams.visible = view === 'all';
    // A single layer is read closely, so every node on it gets its name.
    labels.domElement.classList.toggle('show-extra', view !== 'all');
    for (const item of disposables) item.visible = view === 'all';
  }
  function setView(next) {
    view = next === 'all' ? 'all' : Number(next);
    if (spread < 0.99) explode(true, false);
    markView();
    if (view === 'all') camTo(overview().position, overview().target);
    else {
      const y = SPREAD[view];
      // Shifted right a little so the layer's title, outside the plane's right edge, stays in view.
      camTo(above(3.2, y, topDistance(view)), [3.2, y, 0], 1.2);
    }
    applyFade();
  }
  // Rotating well away from the top view, or zooming far out, brings the other layers back.
  controls.addEventListener('change', () => {
    if (flying || view === 'all') return;
    const tilted = controls.getPolarAngle() > 0.5;
    const far = camera.position.distanceTo(controls.target) > topDistance(view) * 1.9;
    if (tilted || far) { view = 'all'; markView(); applyFade(); }
  });
  function pick(detail) {
    host.dispatchEvent(new CustomEvent('strata-pick', {bubbles:true, detail}));
  }

  // A pulse descends from the rule through the ontology and the history entry,
  // rises to the relative, then follows the kinship route to the reader.
  function clearTrace() {
    trace?.kill();
    trace = null;
    for (const item of disposables.splice(0)) {
      scene.remove(item);
      item.geometry?.dispose?.();
      item.material?.map?.dispose?.();
      item.material?.dispose?.();
    }
    render();
  }
  function runTrace() {
    clearTrace();
    const signal = data.signal;
    const care = careChain();
    if ((!signal?.evidence?.length && !care) || spread < 0.5) return;
    // evidence.ontology runs from the recorded condition to the counted one; the pulse runs the other way.
    const chains = care ? [care] : signal.evidence.filter(item => !item.self).map(item => [
      'r:' + signal.id, ...[...item.ontology].reverse().map(id => 'c:' + id),
      'o:' + item.observation, 'p:' + item.relative, ...[...item.path].reverse().slice(1).map(id => 'p:' + id),
    ]);
    const timeline = gsap.timeline({onUpdate:render});
    for (const chain of chains) {
      const points = chain.map(worldOf).filter(Boolean);
      if (points.length < 2) continue;
      const color = care ? COLORS.signal : COLORS.rule;
      const spark = glowSprite(color, 1.1);
      scene.add(spark);
      disposables.push(spark);
      const path = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.05);
      const trail = tube(points, color, 0.04, 0);
      scene.add(trail);
      // Trails cross every layer, so a single-layer view keeps them hidden.
      trail.visible = spark.visible = view === 'all';
      const progress = {t:0};
      timeline.to(trail.material, {opacity:0.9, duration:0.3}, '<0.15')
        .to(progress, {t:1, duration:1.8, ease:'power1.inOut', onUpdate:() => spark.position.copy(path.getPointAt(progress.t))}, '<')
        .to(spark.material, {opacity:0, duration:0.3, onComplete:() => scene.remove(spark)});
      disposables.push(trail);
    }
    trace = timeline;
  }

  // Camera and target move in one tween: seen from above, the smallest gap between two
  // separate tweens would turn into a spin around the vertical axis.
  let flying = false;
  const motion = {k:0};
  function camTo(position, target, duration = 1.6) {
    gsap.killTweensOf(motion);
    const from = [camera.position.clone(), controls.target.clone()];
    const to = [new THREE.Vector3(...position), new THREE.Vector3(...target)];
    const step = k => {
      camera.position.lerpVectors(from[0], to[0], k);
      controls.target.lerpVectors(from[1], to[1], k);
      controls.update();
      render();
    };
    flying = true;
    if (reduced()) { step(1); flying = false; return; }
    motion.k = 0;
    gsap.to(motion, {k:1, duration, ease:'power2.inOut', onUpdate:() => step(motion.k), onComplete:() => { flying = false; }});
  }
  // Straight above a point, tilted just past the controls' minimum so north stays up.
  const above = (x, y, height) => [x, y + height, height * Math.tan(0.03)];
  function explode(open, moveCamera = true) {
    const to = open ? 1 : 0;
    if (reduced()) { spread = to; applySpread(); runTrace(); }
    else gsap.to({value:spread}, {value:to, duration:1.5, ease:'power3.inOut', onUpdate() { spread = this.targets()[0].value; applySpread(); }, onComplete:runTrace});
    if (moveCamera) camTo(open ? overview().position : above(0, 0, Math.max(26, topDistance(0))), open ? overview().target : [0, 0, 0]);
  }

  tools.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-strata-view]');
    if (viewButton) setView(viewButton.dataset.strataView);
    if (event.target.closest('[data-strata-action="reset"]')) setView('all');
  });
  // Labels are placed in screen space after every frame: below their node when there
  // is room, else above, right or left. Nodes and the toolbar count as taken space.
  // A label that fits nowhere waits until zooming or a single-layer view makes room;
  // the selected person, the index person and whatever is traced or hovered go first.
  const projected = new THREE.Vector3();
  let hovered = null;
  function declutter() {
    const width = labels.domElement.clientWidth, height = labels.domElement.clientHeight;
    if (!width || !height) return;
    const tags = [];
    planes.forEach(plane => {
      if (!plane.visible) return;
      for (const child of plane.userData.content.children) if (child.isCSS2DObject && child.userData.rank != null && child.element.style.display !== 'none') tags.push(child);
    });
    // Read every size first, then write every position, so the page lays out once.
    for (const tag of tags) if (!tag.userData.w) { tag.userData.w = tag.element.offsetWidth; tag.userData.h = tag.element.offsetHeight; }
    const hostBox = host.getBoundingClientRect(), toolBox = tools.getBoundingClientRect();
    const box = rect => [rect.left - hostBox.left, rect.top - hostBox.top, rect.right - hostBox.left, rect.bottom - hostBox.top];
    // The toolbar and each layer's title keep their places; labels go around them.
    const taken = [box(toolBox), ...planes.filter(plane => plane.visible && plane.userData.title.element.isConnected
      && plane.userData.title.element.style.display !== 'none').map(plane => box(plane.userData.title.element.getBoundingClientRect()))];
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const entries = [];
    for (const tag of tags) {
      const {w, h} = tag.userData;
      if (!w) continue;
      projected.setFromMatrixPosition(tag.matrixWorld);
      const distance = projected.distanceTo(camera.position);
      projected.project(camera);
      const sx = (projected.x + 1) / 2 * width, sy = (1 - projected.y) / 2 * height;
      const r = Math.min(30, Math.max(6, tag.userData.radius * height / (2 * tanHalf * distance) + 3));
      const faded = Number(tag.element.style.opacity || 1) < 0.5;
      const rank = (tag.userData.ids?.[0] === hovered ? 1000 : 0) + tag.userData.rank - (faded ? 60 : 0);
      entries.push({element:tag.element, sx, sy, r, w, h, rank, distance});
      if (sx > -r && sx < width + r && sy > -r && sy < height + r) taken.push([sx - r + 3, sy - r + 3, sx + r - 3, sy + r - 3]);
    }
    entries.sort((a, b) => b.rank - a.rank || a.distance - b.distance);
    const free = ([x0, y0, x1, y1]) => taken.every(([a0, b0, a1, b1]) => x1 + 3 <= a0 || a1 + 3 <= x0 || y1 + 1 <= b0 || b1 + 1 <= y0);
    for (const {element, sx, sy, r, w, h} of entries) {
      const spot = [[sx - w / 2, sy + r], [sx - w / 2, sy - r - h], [sx + r, sy - h / 2], [sx - r - w, sy - h / 2]]
        .map(([x, y]) => [x, y, x + w, y + h]).find(free);
      if (spot) {
        taken.push(spot);
        element.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)`;
        element.style.visibility = '';
      } else element.style.visibility = 'hidden';
    }
  }

  // Any node can be clicked: people select, everything else opens its explanation.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function hitObject(event) {
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const targets = planes.filter((plane, index) => view === 'all' || view === index).flatMap(plane => plane.userData.content.children.filter(child => child.userData.pick));
    return raycaster.intersectObjects(targets, false)[0]?.object ?? null;
  }
  const hitAt = event => hitObject(event)?.userData.pick ?? null;
  let down = null, hoverFrame = 0;
  renderer.domElement.addEventListener('pointerdown', event => { down = [event.clientX, event.clientY]; });
  renderer.domElement.addEventListener('click', event => {
    if (down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return;
    const target = hitAt(event);
    if (target) choose(target);
  });
  function choose(target) {
    if (target.kind === 'person') host.closest('.stage')?.querySelector(`[data-action="person"][data-id="${CSS.escape(target.id)}"]`)?.click();
    else pick(target);
  }
  renderer.domElement.addEventListener('pointermove', event => {
    if (event.buttons || hoverFrame) return;
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      const hit = hitObject(event);
      renderer.domElement.style.cursor = hit ? 'pointer' : '';
      // A hovered node's label always shows, even where it was crowded out.
      const id = hit?.userData.ids?.[0] ?? null;
      if (id !== hovered) { hovered = id; render(); }
    });
  });
  const resize = () => {
    const {width, height} = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    labels.setSize(width, height);
    composer?.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  camera.position.set(...above(0, 0, 26));
  controls.target.set(0, 0, 0);
  controls.update();
  build();
  resize();
  camera.position.set(...above(0, 0, Math.max(26, topDistance(0))));
  controls.update();
  render();
  setTimeout(() => explode(true), reduced() ? 0 : 450);

  let lastSignal = initial.signal?.id ?? null;
  let lastCare = initial.activeCare ?? null;
  return {
    update(next) {
      data = next;
      build();
      applySpread();
      applyFade();
      const id = next.signal?.id ?? null;
      const care = next.activeCare ?? null;
      // A new signal or care card starts its pulse; stopping a trace removes its trails at once.
      if (id !== lastSignal || care !== lastCare) runTrace();
      lastSignal = id;
      lastCare = care;
    },
    dispose() {
      trace?.kill();
      gsap.killTweensOf(motion);
      observer.disconnect();
      clear();
      for (const item of disposables) { scene.remove(item); item.geometry.dispose(); item.material.dispose(); }
      controls.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
      tools.remove();
    },
  };
}
