// Free zoom and pan for the 2D family graph. Every paint rebuilds the SVG, so the
// view (centre and scale, per tree) lives here and is applied as a viewBox.
// Wheel or pinch zooms where you point; dragging moves the plane; "Whole family"
// shows everyone and "Fit selection" frames the selected person and their closest relatives.
const READABLE = 0.72;
const MAX = 2.4;
const views = new Map();
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createGraphZoom(root) {
  const pointers = new Map();
  let gesture = null, suppressClick = false, frame = 0, tween = 0, observed = null;
  const resize = new ResizeObserver(() => apply());

  function parts() {
    const scroll = root.querySelector('.genealogy-scroll.zoomable');
    const svg = scroll?.querySelector('svg.genealogy');
    if (!svg || !scroll.clientWidth || !scroll.clientHeight) return null;
    return {scroll, svg, W:scroll.clientWidth, H:scroll.clientHeight, key:svg.dataset.key,
      width:Number(svg.dataset.width), height:Number(svg.dataset.height)};
  }
  // Layout positions, not the transform: the opening animation scales the nodes.
  const centers = svg => new Map([...svg.querySelectorAll('.person-node')].map(node => [node.dataset.id, [Number(node.dataset.x), Number(node.dataset.y)]]));
  const wholeScale = p => Math.min(p.W / p.width, p.H / p.height) * 0.96;
  const limits = p => [Math.min(wholeScale(p), 1) * 0.8, MAX];
  const picked = svg => svg.querySelector('.person-node.picked')?.dataset.id ?? svg.querySelector('.index-node')?.dataset.id;

  function whole(p) {
    return {cx:p.width / 2, cy:p.height / 2, k:Math.min(wholeScale(p), 1.15), mode:'whole'};
  }
  // The selected person with their parents, partners and children; the scale never
  // drops below what keeps names readable, and then the person is centred.
  function fit(p) {
    const at = centers(p.svg);
    const id = picked(p.svg);
    if (!at.has(id)) return whole(p);
    const near = new Set([id]);
    for (const edge of p.svg.querySelectorAll('.edge[data-parent]')) {
      if (edge.dataset.parent === id) near.add(edge.dataset.child);
      if (edge.dataset.child === id) near.add(edge.dataset.parent);
    }
    for (const line of p.svg.querySelectorAll('.partner-line[data-left]')) {
      if (line.dataset.left === id || line.dataset.right === id) { near.add(line.dataset.left); near.add(line.dataset.right); }
    }
    const points = [...near].map(item => at.get(item)).filter(Boolean);
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
    // Room for the badge above each orb and the name, role and icons below it.
    const box = {x0:Math.min(...xs) - 95, x1:Math.max(...xs) + 95, y0:Math.min(...ys) - 70, y1:Math.max(...ys) + 100};
    const k = clamp(Math.min(p.W / (box.x1 - box.x0), p.H / (box.y1 - box.y0)), Math.max(Math.min(wholeScale(p), 1.15), READABLE), 1.3);
    const [px, py] = at.get(id);
    return {cx:(box.x1 - box.x0) * k <= p.W ? (box.x0 + box.x1) / 2 : px,
      cy:(box.y1 - box.y0) * k <= p.H ? (box.y0 + box.y1) / 2 : py, k, mode:'fit', selected:id};
  }
  const initial = p => wholeScale(p) >= READABLE ? whole(p) : fit(p);

  function draw(p, view) {
    const [low, high] = limits(p);
    view.k = clamp(view.k, low, high);
    view.cx = clamp(view.cx, 0, p.width);
    view.cy = clamp(view.cy, 0, p.height);
    const w = p.W / view.k, h = p.H / view.k, x = view.cx - w / 2, y = view.cy - h / 2;
    p.svg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    // Generation names stay at the left edge, and their guides span the view.
    for (const label of p.svg.querySelectorAll('.gen-label')) label.setAttribute('x', String(Math.max(12, x + 12 / view.k)));
    for (const guide of p.svg.querySelectorAll('.gen-guide')) { guide.setAttribute('x1', String(Math.min(0, x))); guide.setAttribute('x2', String(Math.max(p.width, x + w))); }
    const tools = root.querySelector('.zoom-tools');
    if (tools) {
      for (const button of tools.querySelectorAll('[data-zoom=whole], [data-zoom=fit]')) button.setAttribute('aria-pressed', String(view.mode === button.dataset.zoom));
      tools.querySelector('[data-zoom=in]').disabled = view.k >= high - 1e-3;
      tools.querySelector('[data-zoom=out]').disabled = view.k <= low + 1e-3;
      const level = tools.querySelector('.zoom-level');
      if (level) level.textContent = Math.round(view.k * 100) + '%';
    }
  }

  // Called after every paint and on resize.
  function apply() {
    const p = parts();
    if (!p) return;
    if (observed !== p.scroll) { resize.disconnect(); resize.observe(p.scroll); observed = p.scroll; }
    let view = views.get(p.key);
    if (!view) views.set(p.key, view = initial(p));
    else if (view.mode === 'whole') Object.assign(view, whole(p));
    const id = picked(p.svg);
    // A person chosen elsewhere (the People list, a signal) comes into view.
    if (id && id !== view.selected) {
      view.selected = id;
      const at = centers(p.svg).get(id);
      if (at && view.mode !== 'whole') {
        const margin = 60 / view.k;
        const halfW = p.W / view.k / 2, halfH = p.H / view.k / 2;
        if (Math.abs(at[0] - view.cx) > halfW - margin || Math.abs(at[1] - view.cy) > halfH - margin) Object.assign(view, {cx:at[0], cy:at[1], mode:'free'});
      }
    }
    draw(p, view);
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const p = parts();
      if (p && views.has(p.key)) draw(p, views.get(p.key));
    });
  }
  function animateTo(p, target) {
    cancelAnimationFrame(tween);
    const view = views.get(p.key) ?? target;
    views.set(p.key, view);
    const from = {...view};
    if (reduced()) { Object.assign(view, target); draw(p, view); return; }
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, (now - start) / 380), ease = 1 - (1 - t) ** 3;
      // Scale moves geometrically, so zooming feels even at every level.
      view.k = from.k * (target.k / from.k) ** ease;
      view.cx = from.cx + (target.cx - from.cx) * ease;
      view.cy = from.cy + (target.cy - from.cy) * ease;
      view.mode = target.mode;
      if (target.selected) view.selected = target.selected;
      draw(p, view);
      if (t < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }
  // Scale by a factor while the layout point under (sx, sy) stays put.
  function zoomAt(p, factor, sx, sy, animate = false) {
    const view = views.get(p.key);
    if (!view) return;
    const box = p.scroll.getBoundingClientRect();
    const ox = (sx ?? box.left + p.W / 2) - box.left - p.W / 2, oy = (sy ?? box.top + p.H / 2) - box.top - p.H / 2;
    const [low, high] = limits(p);
    const k = clamp(view.k * factor, low, high);
    const lx = view.cx + ox / view.k, ly = view.cy + oy / view.k;
    const target = {cx:lx - ox / k, cy:ly - oy / k, k, mode:'free'};
    if (animate) animateTo(p, target);
    else { Object.assign(view, target); schedule(); }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest?.('[data-zoom]');
    if (!button) return;
    const p = parts();
    if (!p) return;
    const action = button.dataset.zoom;
    if (action === 'in' || action === 'out') zoomAt(p, action === 'in' ? 1.4 : 1 / 1.4, null, null, true);
    if (action === 'whole') animateTo(p, whole(p));
    if (action === 'fit') animateTo(p, fit(p));
  });
  // After a drag, the click that ends it must not select a person or toggle focus.
  root.addEventListener('click', event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);

  root.addEventListener('pointerdown', event => {
    const scroll = event.target.closest?.('.genealogy-scroll.zoomable');
    if (!scroll || event.target.closest('.zoom-tools') || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const p = parts();
    if (!p || !views.has(p.key)) return;
    cancelAnimationFrame(tween);
    // A first finger starts afresh, whatever an interrupted gesture left behind.
    if (event.isPrimary) pointers.clear();
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    const view = views.get(p.key);
    if (pointers.size === 1) gesture = {type:'pan', x:event.clientX, y:event.clientY, cx:view.cx, cy:view.cy, k:view.k, moved:false};
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = {type:'pinch', d:Math.hypot(a.x - b.x, a.y - b.y) || 1, mx:(a.x + b.x) / 2, my:(a.y + b.y) / 2, cx:view.cx, cy:view.cy, k:view.k, moved:true};
    }
  });
  root.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    const p = parts();
    const view = p && views.get(p.key);
    if (!view) return;
    if (gesture.type === 'pan') {
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (!gesture.moved && Math.hypot(dx, dy) < (event.pointerType === 'mouse' ? 5 : 9)) return;
      if (!gesture.moved) {
        gesture.moved = true;
        p.scroll.setPointerCapture?.(event.pointerId);
        p.scroll.classList.add('panning');
      }
      Object.assign(view, {cx:gesture.cx - dx / view.k, cy:gesture.cy - dy / view.k, mode:'free'});
    } else if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const box = p.scroll.getBoundingClientRect();
      const [low, high] = limits(p);
      const k = clamp(gesture.k * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d, low, high);
      const ox0 = gesture.mx - box.left - p.W / 2, oy0 = gesture.my - box.top - p.H / 2;
      const ox = (a.x + b.x) / 2 - box.left - p.W / 2, oy = (a.y + b.y) / 2 - box.top - p.H / 2;
      const lx = gesture.cx + ox0 / gesture.k, ly = gesture.cy + oy0 / gesture.k;
      Object.assign(view, {k, cx:lx - ox / k, cy:ly - oy / k, mode:'free'});
    }
    schedule();
  });
  const release = event => {
    if (!pointers.delete(event.pointerId)) return;
    if (gesture?.moved) suppressClick = event.type === 'pointerup';
    // Clicks that follow a drag arrive in the same task; anything later is a new click.
    setTimeout(() => { suppressClick = false; }, 0);
    root.querySelector('.genealogy-scroll.panning')?.classList.remove('panning');
    const rest = [...pointers.values()][0];
    const p = parts();
    const view = p && views.get(p.key);
    gesture = rest && view ? {type:'pan', x:rest.x, y:rest.y, cx:view.cx, cy:view.cy, k:view.k, moved:true} : null;
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);

  root.addEventListener('wheel', event => {
    if (!event.target.closest?.('.genealogy-scroll.zoomable') || event.target.closest('.zoom-tools')) return;
    const p = parts();
    if (!p) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? p.H : 1);
    zoomAt(p, Math.exp(-clamp(delta, -600, 600) * 0.0018), event.clientX, event.clientY);
  }, {passive:false});

  // Keyboard: + and - zoom, 0 shows the whole family, arrows move the plane.
  root.addEventListener('keydown', event => {
    if (!event.target.matches?.('.genealogy-scroll.zoomable') || event.ctrlKey || event.metaKey || event.altKey) return;
    const p = parts();
    const view = p && views.get(p.key);
    if (!view) return;
    const step = 80 / view.k;
    const moves = {ArrowLeft:[-step, 0], ArrowRight:[step, 0], ArrowUp:[0, -step], ArrowDown:[0, step]};
    if (event.key === '+' || event.key === '=') zoomAt(p, 1.4, null, null, true);
    else if (event.key === '-' || event.key === '_') zoomAt(p, 1 / 1.4, null, null, true);
    else if (event.key === '0') animateTo(p, whole(p));
    else if (moves[event.key]) animateTo(p, {cx:view.cx + moves[event.key][0], cy:view.cy + moves[event.key][1], k:view.k, mode:'free'});
    else return;
    event.preventDefault();
  });
  // A person reached with the keyboard is brought into view.
  root.addEventListener('focusin', event => {
    const node = event.target.closest?.('.genealogy-scroll.zoomable .person-node');
    const p = node && parts();
    const view = p && views.get(p.key);
    const at = view && centers(p.svg).get(node.dataset.id);
    if (!at) return;
    const halfW = p.W / view.k / 2 - 50 / view.k, halfH = p.H / view.k / 2 - 50 / view.k;
    if (Math.abs(at[0] - view.cx) > halfW || Math.abs(at[1] - view.cy) > halfH) animateTo(p, {cx:at[0], cy:at[1], k:view.k, mode:'free'});
  });

  return {apply};
}
