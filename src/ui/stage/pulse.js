import { gsap } from 'gsap';

const SVG = 'http://www.w3.org/2000/svg';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let current = null;

function layer(svg) {
  return svg.querySelector('.pulse-layer');
}

function centerOf(svg, id) {
  const node = svg.querySelector(`.person-node[data-id="${CSS.escape(id)}"]`);
  const match = node?.getAttribute('transform')?.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function edgeBetween(svg, a, b) {
  const down = svg.querySelector(`.edge[data-parent="${CSS.escape(a)}"][data-child="${CSS.escape(b)}"]`);
  if (down) return {path:down, forward:true};
  const up = svg.querySelector(`.edge[data-parent="${CSS.escape(b)}"][data-child="${CSS.escape(a)}"]`);
  return up ? {path:up, forward:false} : null;
}

function dot(svg, color = '#ffffff', r = 4.2) {
  const circle = document.createElementNS(SVG, 'circle');
  circle.setAttribute('class', 'pulse-dot');
  circle.setAttribute('r', r);
  circle.style.fill = color;
  layer(svg)?.append(circle);
  return circle;
}

export function ignite(svg, id, color = '#ffffff', timeline = gsap.timeline()) {
  const at = centerOf(svg, id);
  if (!at) return timeline;
  const ring = document.createElementNS(SVG, 'circle');
  ring.setAttribute('class', 'ignite');
  ring.setAttribute('cx', at[0]);
  ring.setAttribute('cy', at[1]);
  ring.style.stroke = color;
  layer(svg)?.append(ring);
  return timeline.fromTo(ring, {attr:{r:20}, opacity:0.95, strokeWidth:3}, {attr:{r:46}, opacity:0, strokeWidth:0.5,
    duration:0.55, ease:'power2.out', onComplete:() => ring.remove()}, '<');
}

// A light travels along each hop. Going up means against the parent-to-child
// direction of the edge, which is exactly what the directed query allows only
// until the common ancestor.
function travel(svg, route, {color = '#ffffff', hop = 0.42, onPhase} = {}) {
  const timeline = gsap.timeline();
  const light = dot(svg, color);
  const start = centerOf(svg, route[0]);
  if (start) gsap.set(light, {attr:{cx:start[0], cy:start[1]}});
  ignite(svg, route[0], color, timeline);
  for (let i = 0; i < route.length - 1; i += 1) {
    const step = edgeBetween(svg, route[i], route[i + 1]);
    if (!step) continue;
    const length = step.path.getTotalLength();
    const progress = {t:0};
    timeline.call(() => onPhase?.(step.forward ? 'down' : 'up'));
    timeline.to(progress, {t:1, duration:hop, ease:'power1.inOut', onUpdate:() => {
      const point = step.path.getPointAtLength((step.forward ? progress.t : 1 - progress.t) * length);
      light.setAttribute('cx', point.x);
      light.setAttribute('cy', point.y);
    }});
    ignite(svg, route[i + 1], color, timeline);
  }
  timeline.to(light, {opacity:0, duration:0.25, onComplete:() => light.remove()});
  return timeline;
}

function lightCypher(root, phase) {
  for (const line of root?.querySelectorAll('.cypher span') || []) {
    line.classList.toggle('lit', phase !== null && line.dataset.phase === phase);
  }
}

export function stop() {
  current?.kill();
  current = null;
}

export function pulseRoute(stage, route, color = '#b6ff3b') {
  const svg = stage?.querySelector('svg.genealogy');
  stop();
  if (!svg || !route || route.length < 2) return;
  if (reduced()) return;
  const timeline = gsap.timeline({onComplete:() => lightCypher(stage, 'result')});
  timeline.add(travel(svg, route, {color, onPhase:phase => lightCypher(stage, phase)}));
  current = timeline;
}

// The naive walk spreads in every direction at once and spills onto people the
// directed rule never reaches.
export function leak(stage, naive) {
  const svg = stage?.querySelector('svg.genealogy');
  stop();
  if (!svg || !naive || reduced()) return;
  const leaked = new Set(naive.leaks.map(item => item.id));
  const timeline = gsap.timeline({onComplete:() => lightCypher(stage, 'result')});
  timeline.call(() => lightCypher(stage, 'filter'));
  naive.results.forEach((row, index) => {
    timeline.add(travel(svg, row.path, {color:leaked.has(row.id) ? '#ff4d6d' : '#9fb8ad', hop:0.3}), index * 0.12);
  });
  current = timeline;
}

// Rule, then ontology, then the recorded history, then the kinship route.
export function traceSignal(stage, signal, subject) {
  const svg = stage?.querySelector('svg.genealogy');
  stop();
  if (!svg || !signal?.evidence?.length) return;
  if (reduced()) { lightCypher(stage, 'result'); return; }
  const timeline = gsap.timeline({onComplete:() => lightCypher(stage, 'result')});
  timeline.call(() => lightCypher(stage, 'rule')).to({}, {duration:0.45});
  timeline.call(() => lightCypher(stage, 'ontology')).to({}, {duration:0.45});
  timeline.call(() => lightCypher(stage, 'history'));
  for (const item of signal.evidence) ignite(svg, item.relative, '#ff3dcb', timeline);
  timeline.to({}, {duration:0.5});
  const routes = signal.evidence.filter(item => item.path?.length > 1 && item.path[0] === subject);
  routes.forEach((item, index) => {
    timeline.add(travel(svg, item.path, {color:'#ffc447', onPhase:phase => lightCypher(stage, phase)}), index === 0 ? '>' : '<0.18');
  });
  current = timeline;
}

// A changed parent link loses its light: sparks fly from the cut.
export function cut(stage, parent, child) {
  const svg = stage?.querySelector('svg.genealogy');
  const edge = svg?.querySelector(`.edge[data-parent="${CSS.escape(parent)}"][data-child="${CSS.escape(child)}"]`);
  if (!edge || reduced()) return;
  const middle = edge.getPointAtLength(edge.getTotalLength() / 2);
  const timeline = gsap.timeline();
  for (let i = 0; i < 12; i += 1) {
    const spark = dot(svg, i % 2 ? '#ffffff' : '#ff4d6d', 1.8);
    const angle = (Math.PI * 2 * i) / 12;
    timeline.fromTo(spark, {attr:{cx:middle.x, cy:middle.y}, opacity:1},
      {attr:{cx:middle.x + Math.cos(angle) * 34, cy:middle.y + Math.sin(angle) * 34}, opacity:0, duration:0.7,
        ease:'power3.out', onComplete:() => spark.remove()}, 0);
  }
  timeline.fromTo(edge, {opacity:0.2}, {opacity:1, duration:0.9, ease:'power2.out'}, 0);
}

// On first open the family assembles: filaments draw, then people light up.
export function intro(stage) {
  const svg = stage?.querySelector('svg.genealogy');
  if (!svg || reduced()) return;
  const edges = [...svg.querySelectorAll('.edge')];
  const nodes = [...svg.querySelectorAll('.person-node')];
  for (const edge of edges) {
    const length = edge.getTotalLength();
    gsap.fromTo(edge, {strokeDasharray:length, strokeDashoffset:length},
      {strokeDashoffset:0, duration:1.1, ease:'power2.inOut', delay:0.15,
        onComplete:() => { edge.style.strokeDasharray = ''; edge.style.strokeDashoffset = ''; }});
  }
  gsap.from(nodes, {opacity:0, scale:0.4, transformOrigin:'center', duration:0.6, ease:'back.out(2)', stagger:0.07, clearProps:'opacity'});
}
