// On a phone, the details panel is a bottom sheet with three heights. Dragging its handle
// or its tab row moves it with the finger; on release it settles at the nearest height,
// or at the next one in the direction of a quick flick. A tap on the handle still steps
// through the heights, and the keyboard keeps using that button.
const PHONE = '(max-width:760px)';
const ORDER = ['min', 'half', 'full'];

export function attachSheetDrag(root, settle) {
  let drag = null, suppressClick = false;
  // The same heights the stylesheet gives each state (64px, 40dvh, 86dvh).
  const heights = () => ({min:64, half:Math.round(innerHeight * 0.40), full:Math.round(innerHeight * 0.86)});

  root.addEventListener('pointerdown', event => {
    const grip = event.target.closest?.('.sheet-handle, .panel-head');
    const panel = grip?.closest('.family-panel');
    const shell = panel?.closest('.family-shell');
    if (!shell || !matchMedia(PHONE).matches || shell.classList.contains('panel-expanded')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    drag = {id:event.pointerId, y:event.clientY, start:panel.getBoundingClientRect().height, grip, panel, shell, moved:false,
      samples:[[event.timeStamp, event.clientY]]};
  });
  root.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      drag.moved = true;
      drag.grip.setPointerCapture?.(event.pointerId);
      drag.panel.style.transition = 'none';
      drag.shell.classList.add('sheet-dragging');
    }
    const {min, full} = heights();
    drag.panel.style.height = Math.min(full, Math.max(min, drag.start - dy)) + 'px';
    drag.samples.push([event.timeStamp, event.clientY]);
    if (drag.samples.length > 5) drag.samples.shift();
    event.preventDefault();
  });
  const release = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const {panel, shell, moved, samples} = drag;
    drag = null;
    if (!moved) return;
    // The click that ends a drag must not also step the sheet or switch tabs.
    suppressClick = event.type === 'pointerup';
    setTimeout(() => { suppressClick = false; }, 0);
    const size = heights();
    const now = panel.getBoundingClientRect().height;
    const [t0, y0] = samples[0], [t1, y1] = samples.at(-1);
    const speed = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
    let target = ORDER.reduce((best, name) => Math.abs(size[name] - now) < Math.abs(size[best] - now) ? name : best, 'half');
    if (Math.abs(speed) > 0.5) {
      target = speed < 0 ? ORDER.find(name => size[name] > now + 4) ?? 'full'
        : ORDER.filter(name => size[name] < now - 4).at(-1) ?? 'min';
    }
    panel.style.transition = 'height .22s ease';
    panel.style.height = size[target] + 'px';
    setTimeout(() => { shell.classList.remove('sheet-dragging'); settle(target); }, 220);
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  root.addEventListener('click', event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
}
