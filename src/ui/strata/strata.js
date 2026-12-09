// Four stacked layers of the same Relate graph, in 3D. The view opens from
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

const COLORS = {
  bio:0x2ef2d0, adoptive:0x7f9bb4, partner:0xc4b5ff, cardio:0xff3dcb, onco:0xff8a5c, metabolic:0x8b6cff,
  onto:0x8b6cff, rule:0xffc447, signal:0xb6ff3b, slate:0x5b6b73, white:0xffffff,
};
const LAYERS = [
  {title:'1 · Family', detail:'PARENT_OF · PARTNER_OF', color:COLORS.bio},
  {title:'2 · Recorded history', detail:'REPORTED_HISTORY · OF', color:COLORS.cardio},
  {title:'3 · Disease ontology', detail:'IS_A · PREDISPOSES_TO', color:COLORS.onto},
  {title:'4 · Rules and guidelines', detail:'COUNTS · TRIGGERED_BY · CITES', color:COLORS.rule},
];
const SPREAD = [0, -5.6, -11.2, -16.8];
const SHORT_GUIDE = {
  'fh-contact-v1':'CDC cascade', 'cdc-tier1':'CDC Tier 1', 'nice-cg71':'NICE CG71', 'acc-aha-2019':'ACC/AHA 2019',
  'usmstf-2017':'USMSTF 2017', 'uspstf-brca-2019':'USPSTF 2019', 'fhs7-2009':'FHS-7', 'amsterdam-ii-1999':'Vasen 1999',
  'ada-2026-s2':'ADA 2026', 'genereviews-hboc':'GeneReviews HBOC', 'genereviews-lynch':'GeneReviews Lynch',
};
const SHORT_RULE = {
  'ascvd-premature-fdr':'Premature ASCVD', 'crc-fdr':'Colorectal FDR', 'hboc-fhs7':'FHS-7 screen',
  'lynch-amsterdam-ii':'Amsterdam II', 't2d-fdr':'Diabetes FDR', 'cascade-fh':'FH cascade',
  'cascade-hboc':'HBOC cascade', 'cascade-lynch':'Lynch cascade',
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  Object.assign(labels.domElement.style, {position:'absolute', inset:'0', pointerEvents:'none'});
  host.append(labels.domElement);
  const tools = document.createElement('div');
  tools.className = 'strata-tools';
  tools.innerHTML = '<button type="button" data-strata-action="toggle">Collapse layers</button><button type="button" data-strata-action="reset">Reset view</button>';
  host.append(tools);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050a08, 0.018);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 10;
  controls.maxDistance = 60;
  controls.minPolarAngle = 0.02;
  controls.maxPolarAngle = 1.32;
  let composer = null;
  if (!coarse) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.12));
    composer.addPass(new OutputPass());
  }
  const render = () => {
    if (composer) composer.render(); else renderer.render(scene, camera);
    labels.render(scene, camera);
  };
  controls.addEventListener('change', render);

  const planes = [];
  const world = new THREE.Group();
  scene.add(world);
  for (const [index, layer] of LAYERS.entries()) {
    const group = new THREE.Group();
    const grid = new THREE.GridHelper(16, 16, layer.color, layer.color);
    grid.material.transparent = true;
    grid.material.opacity = 0.07;
    group.add(grid);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(16, 11),
      new THREE.MeshBasicMaterial({color:layer.color, transparent:true, opacity:0.035, side:THREE.DoubleSide, depthWrite:false}));
    glass.rotation.x = -Math.PI / 2;
    group.add(glass);
    const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-8, 0, -5.5), new THREE.Vector3(8, 0, -5.5), new THREE.Vector3(8, 0, 5.5), new THREE.Vector3(-8, 0, 5.5)]),
    new THREE.LineBasicMaterial({color:layer.color, transparent:true, opacity:0.35}));
    group.add(rim);
    const title = label(layer.title, 'strata-label');
    const detail = document.createElement('small');
    detail.textContent = layer.detail;
    title.element.append(detail);
    // Back-right corner: from the default camera it falls on the empty right side of the view.
    title.position.set(8.2, 0.05, -5.5);
    title.center.set(0, 0.5);
    group.add(title);
    const content = new THREE.Group();
    group.add(content);
    group.userData.content = content;
    world.add(group);
    planes.push(group);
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
    const scale = Math.min(13.5 / width, 8.6 / height);
    const toPlane = ([x, y]) => [(x - width / 2) * scale, (y - height / 2) * scale];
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
    front.forEach((item, i) => place('c:' + item.id, 2, -5 + i * (10 / Math.max(1, front.length - 1)), -2.6));
    back.forEach((item, i) => place('c:' + item.id, 2, -7 + i * (14 / Math.max(1, back.length - 1)), 1.2 + (i % 2) * 2.2));
    // Layer 4: rules in front, the guidelines they cite behind.
    const rules = layers?.rules || [];
    rules.forEach((item, i) => place('r:' + item.rule.id, 3, -6.5 + i * (13 / Math.max(1, rules.length - 1)), -2.4));
    const guidelines = [...new Map(rules.flatMap(item => item.guidelines).map(g => [g.id, g])).values()];
    guidelines.forEach((item, i) => place('g:' + item.id, 3, -7 + i * (14 / Math.max(1, guidelines.length - 1)), 1.8 + (i % 2) * 1.6));

    const add = (layer, object) => planes[layer].userData.content.add(object);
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
      add(0, orb);
      const halo = glowSprite(color, index ? 1.6 : 1.2);
      halo.position.copy(local);
      add(0, halo);
      const tag = label(person.name, 'strata-node' + (highlight.size && !highlight.has(person.id) && person.id !== data.selected ? ' dim' : ''));
      tag.position.copy(local).add(new THREE.Vector3(0, 0.05, 0.62));
      add(0, tag);
    }
    for (const edge of state.edges) {
      const a = positions.get('p:' + edge.parent).local, b = positions.get('p:' + edge.child).local;
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.25, 0));
      add(0, edge.kind === 'biological' ? tube([a, mid, b], COLORS.bio, 0.03, 0.7) : dashed([a, mid, b], COLORS.adoptive));
    }
    for (const {left, right} of state.partners || []) {
      const a = positions.get('p:' + left).local, b = positions.get('p:' + right).local;
      add(0, dashed([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.35, 0)), b], COLORS.partner));
    }
    for (const item of history) {
      const {local} = positions.get('o:' + item.id);
      const color = COLORS[categoryOf(item.condition)];
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({color}));
      gem.position.copy(local);
      add(1, gem);
      const glow = glowSprite(color, 0.9);
      glow.position.copy(local);
      add(1, glow);
      const tag = label((item.onsetAge != null ? item.onsetAge + ' · ' : '') + (conditions.find(c => c.id === item.condition)?.label || item.condition), 'strata-node small');
      tag.position.copy(local).add(new THREE.Vector3(0, 0.05, 0.45));
      add(1, tag);
    }
    for (const item of conditions) {
      const {local} = positions.get('c:' + item.id);
      const color = item.kind === 'disease' ? COLORS[categoryOf(item.id)] : COLORS.onto;
      const node = new THREE.Mesh(item.kind === 'disease' ? new THREE.SphereGeometry(0.17, 16, 12) : new THREE.IcosahedronGeometry(0.3),
        new THREE.MeshBasicMaterial({color, wireframe:item.kind !== 'disease'}));
      node.position.copy(local);
      add(2, node);
      if (item.kind !== 'disease' || recorded.has(item.id) || traced.has(item.id)) {
        const tag = label(item.label.replace('Hereditary breast and ovarian cancer syndrome', 'HBOC syndrome')
          .replace('Atherosclerotic cardiovascular disease', 'ASCVD'), 'strata-node small' + (traced.size && !traced.has(item.id) ? ' dim' : ''));
        tag.position.copy(local).add(new THREE.Vector3(0, 0.05, 0.42));
        add(2, tag);
      }
      for (const link of item.links) {
        const target = positions.get('c:' + link.to);
        if (!target) continue;
        const mid = local.clone().lerp(target.local, 0.5).add(new THREE.Vector3(0, 0.6, 0));
        add(2, tube([local, mid, target.local], COLORS.onto, link.type === 'IS_A' ? 0.03 : 0.018, 0.55));
      }
    }
    for (const item of rules) {
      const {local} = positions.get('r:' + item.rule.id);
      const cascade = item.rule.tier === 'cascade';
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), new THREE.MeshBasicMaterial({color:cascade ? COLORS.bio : COLORS.rule}));
      node.position.copy(local);
      add(3, node);
      const tag = label(SHORT_RULE[item.rule.id] || item.rule.id, 'strata-node small');
      tag.position.copy(local).add(new THREE.Vector3(0, 0.05, 0.5));
      add(3, tag);
      for (const guideline of item.guidelines) {
        const target = positions.get('g:' + guideline.id).local;
        add(3, tube([local, local.clone().lerp(target, 0.5).add(new THREE.Vector3(0, 0.3, 0)), target], COLORS.rule, 0.012, 0.35));
      }
    }
    for (const item of guidelines) {
      const {local} = positions.get('g:' + item.id);
      const node = glowSprite(COLORS.rule, 0.55);
      node.position.copy(local);
      add(3, node);
      if (cited.has(item.id)) {
        const tag = label(SHORT_GUIDE[item.id] || item.id, 'strata-node small');
        tag.position.copy(local).add(new THREE.Vector3(0, 0.05, 0.38));
        add(3, tag);
      }
    }
    rebuildBeams();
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
      beams.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
        new THREE.LineBasicMaterial({color, transparent:true, opacity})));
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
  }
  // COUNTS and TRIGGERED_BY come from the same catalog that seeds the store.
  const ruleCounts = id => {
    const rule = RULE_CATALOG.find(item => item.id === id);
    return rule ? [...rule.counts, ...(rule.triggeredBy ? [rule.triggeredBy] : [])] : [];
  };

  function applySpread() {
    planes.forEach((plane, index) => { plane.position.y = SPREAD[index] * spread; });
    rebuildBeams();
    render();
  }

  // A pulse descends from the rule through the ontology and the history entry,
  // rises to the relative, then follows the kinship route to the reader.
  function runTrace() {
    trace?.kill();
    for (const trail of disposables.splice(0)) { scene.remove(trail); trail.geometry.dispose(); trail.material.dispose(); }
    const signal = data.signal;
    if (!signal?.evidence?.length || spread < 0.5) return;
    // evidence.ontology runs from the recorded condition to the counted one; the pulse runs the other way.
    const chains = signal.evidence.filter(item => !item.self).map(item => [
      'r:' + signal.id, ...[...item.ontology].reverse().map(id => 'c:' + id),
      'o:' + item.observation, 'p:' + item.relative, ...[...item.path].reverse().slice(1).map(id => 'p:' + id),
    ]);
    const timeline = gsap.timeline({onUpdate:render});
    for (const chain of chains) {
      const points = chain.map(worldOf).filter(Boolean);
      if (points.length < 2) continue;
      const spark = glowSprite(COLORS.rule, 1.1);
      scene.add(spark);
      const path = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.05);
      const trail = tube(points, COLORS.rule, 0.04, 0);
      scene.add(trail);
      const progress = {t:0};
      timeline.to(trail.material, {opacity:0.9, duration:0.3}, '<0.15')
        .to(progress, {t:1, duration:1.8, ease:'power1.inOut', onUpdate:() => spark.position.copy(path.getPointAt(progress.t))}, '<')
        .to(spark.material, {opacity:0, duration:0.3, onComplete:() => { scene.remove(spark); spark.material.map.dispose(); spark.material.dispose(); }});
      disposables.push(trail);
    }
    trace = timeline;
  }

  function camTo(position, target, duration = 1.6) {
    if (reduced()) { camera.position.set(...position); controls.target.set(...target); controls.update(); render(); return; }
    gsap.to(camera.position, {x:position[0], y:position[1], z:position[2], duration, ease:'power2.inOut', onUpdate:() => { controls.update(); render(); }});
    gsap.to(controls.target, {x:target[0], y:target[1], z:target[2], duration, ease:'power2.inOut'});
  }
  function explode(open) {
    tools.querySelector('[data-strata-action="toggle"]').textContent = open ? 'Collapse layers' : 'Reveal layers';
    const to = open ? 1 : 0;
    if (reduced()) { spread = to; applySpread(); runTrace(); }
    else gsap.to({value:spread}, {value:to, duration:1.5, ease:'power3.inOut', onUpdate() { spread = this.targets()[0].value; applySpread(); }, onComplete:runTrace});
    camTo(open ? [19, 6, 28] : [0, 26, 0.01], open ? [0, -9.2, 0] : [0, 0, 0]);
  }

  tools.addEventListener('click', event => {
    const action = event.target.closest('[data-strata-action]')?.dataset.strataAction;
    if (action === 'toggle') explode(spread < 0.5);
    if (action === 'reset') { explode(true); }
  });
  const raycaster = new THREE.Raycaster();
  renderer.domElement.addEventListener('click', event => {
    const box = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), camera);
    const hit = raycaster.intersectObjects(planes[0].userData.content.children, false).find(item => item.object.userData.person);
    if (hit) host.closest('.stage')?.querySelector(`[data-action="person"][data-id="${CSS.escape(hit.object.userData.person)}"]`)?.click();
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

  camera.position.set(0, 26, 0.01);
  controls.target.set(0, 0, 0);
  controls.update();
  build();
  resize();
  setTimeout(() => explode(true), reduced() ? 0 : 450);

  let lastSignal = initial.signal?.id ?? null;
  return {
    update(next) {
      data = next;
      build();
      applySpread();
      const id = next.signal?.id ?? null;
      if (id && id !== lastSignal) runTrace();
      lastSignal = id;
    },
    dispose() {
      trace?.kill();
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(controls.target);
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
