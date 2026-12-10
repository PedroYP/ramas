// Guided tours: a translucent backdrop with a cut-out around one control and a
// glass card that explains it. Keyboard: Enter or → next, ← back, Esc closes.
// Steps whose target is not on screen (a hidden rail on a phone) are skipped.
import { escape as e } from './icons.js';
import { mascot } from './brand.js';

export const TOURS = {
  family:{title:'The family graph', steps:[
    {target:'.family-shell .stage-canvas', title:'Your family as a graph',
      text:'Each orb is a person. Glowing threads are biological parent links, dashed threads are adoptive, and dotted arcs join partners. Click someone to focus on them; everything unrelated dims.'},
    {target:'.stage-legend-box', title:'What the symbols mean',
      text:'Open this key whenever a color or icon is unclear. Ribbons follow the awareness colors patient groups use: blue for colorectal, pink for breast, teal for ovarian.'},
    {target:'.family-switch > summary', title:'Families and people',
      text:'Click the graph’s title to switch between the example, your own tree and the families you look after as a caregiver or family doctor. People, beside it, finds anyone by name.'},
    {target:'#tab-signals', title:'Signals',
      text:'Ramas checks published criteria against the selected person’s family history. Open a signal to see why it appeared and what is missing, then trace it through the layers.'},
    {target:'[data-action="stage-mode"][data-id="strata"]', title:'Five layers in 3D',
      text:'See the same graph as five stacked layers: family, recorded history, disease ontology, the rules with their guidelines, and the care advice those paths lead to.'},
    {target:'.stage-add', title:'Edit the family',
      text:'Add relatives here. Right-click any person, or press and hold on a phone, for more: add a parent or sibling, connect two people, record a condition.'},
  ]},
  layers:{title:'The 3D layers', mode:'strata', steps:[
    {target:'.strata-views', title:'One layer at a time',
      text:'Fly to a single layer. The others fade so you can read it: 1 is the family, 2 what each person had, 3 how conditions relate, 4 the rules and the guidelines they cite.'},
    {target:'.strata-host canvas', title:'Move around',
      text:'Drag to rotate. Right-drag, or use two fingers, to move. Scroll to zoom toward the point under your cursor.'},
    {target:'.strata-label', title:'Click to learn',
      text:'Click a layer title, a condition, a rule or a guideline to open a short explanation, in plain words and for clinicians, with its sources.'},
    {target:'#tab-signals', title:'Trace a signal',
      text:'In Signals, choose “Trace through the layers”. A pulse runs from the rule, through the ontology and the recorded history, to the relative and back to the person.'},
  ]},
  editing:{title:'Editing your family', steps:[
    {target:'.stage-add', title:'Add a relative',
      text:'Name the person, say how they are related in a sentence (“This person is a sister of Ana”) and, if you know them, add a birth year and other details.'},
    {target:'.genealogy .person-node', title:'Actions on a person',
      text:'Right-click a person, or press and hold, for quick actions: add a mother, father, child, sibling or partner, connect to someone already here, edit, or remove.'},
    {target:'#tab-health', title:'Health history',
      text:'Record conditions with a search that understands common names and small typos. If you do not know the age, mark it unknown: rules that need it will say so.'},
    {target:'.family-switch > summary', title:'More than one family',
      text:'Create a tree for your own family, for a family you care for, or for a patient’s family if you are their doctor. Each tree stays separate on this device.'},
  ]},
};

const visible = element => {
  if (!element) return false;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight
    && getComputedStyle(element).visibility !== 'hidden';
};

export function createTour({prepare, onClose} = {}) {
  const layer = document.createElement('div');
  layer.className = 'tour';
  layer.hidden = true;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-labelledby', 'tour-title');
  layer.innerHTML = '<div class="tour-spot" aria-hidden="true"></div><div class="tour-card"></div>';
  document.body.append(layer);
  const spot = layer.querySelector('.tour-spot');
  const card = layer.querySelector('.tour-card');
  let tour = null, steps = [], index = 0, returnFocus = null;

  function place() {
    const step = steps[index];
    const target = step && document.querySelector(step.target);
    const shown = visible(target);
    layer.classList.toggle('no-target', !shown);
    const gap = 10;
    if (shown) {
      const box = target.getBoundingClientRect();
      const pad = 8;
      Object.assign(spot.style, {left:box.left - pad + 'px', top:box.top - pad + 'px', width:box.width + pad * 2 + 'px', height:box.height + pad * 2 + 'px'});
      const width = card.offsetWidth, height = card.offsetHeight;
      let top = box.bottom + pad + gap;
      if (top + height > innerHeight - 12) top = box.top - pad - gap - height;
      if (top < 12) top = Math.max(12, Math.min(innerHeight - height - 12, box.top + box.height / 2 - height / 2));
      let left = box.left + box.width / 2 - width / 2;
      if (top < box.bottom && top + height > box.top) left = box.right + pad + gap + width < innerWidth ? box.right + pad + gap : box.left - pad - gap - width;
      card.style.left = Math.max(12, Math.min(innerWidth - width - 12, left)) + 'px';
      card.style.top = Math.max(12, top) + 'px';
    } else {
      card.style.left = Math.max(12, innerWidth / 2 - card.offsetWidth / 2) + 'px';
      card.style.top = Math.max(12, innerHeight / 2 - card.offsetHeight / 2) + 'px';
    }
  }

  function show(next) {
    index = next;
    const step = steps[index];
    const target = document.querySelector(step.target);
    target?.scrollIntoView?.({block:'nearest', inline:'nearest'});
    const pose = index === 0 ? 'walk' : index === steps.length - 1 ? 'magnifier' : 'graph';
    card.innerHTML = `${mascot(pose, {size:64, className:'mascot tour-mascot'})}<span class="tour-count">${e(tour.title)} · ${index + 1} of ${steps.length}</span>
      <h2 id="tour-title">${e(step.title)}</h2><p>${e(step.text)}</p>
      <div class="tour-actions"><button type="button" class="link-button" data-tour="skip">Skip tour</button>
        <span>${index ? '<button type="button" class="secondary-button" data-tour="back">Back</button>' : ''}
        <button type="button" class="primary-button" data-tour="next">${index === steps.length - 1 ? 'Done' : 'Next'}</button></span></div>`;
    place();
    card.querySelector('[data-tour="next"]').focus({preventScroll:true});
  }

  function close() {
    if (layer.hidden) return;
    layer.hidden = true;
    document.body.classList.remove('touring');
    returnFocus?.focus?.({preventScroll:true});
    onClose?.(tour);
    tour = null;
  }

  async function start(name) {
    const chosen = TOURS[name];
    if (!chosen) return;
    await prepare?.(chosen);
    // Skip steps whose target is missing, but keep the tour if none are shown at all.
    const present = chosen.steps.filter(step => visible(document.querySelector(step.target)));
    steps = present.length ? present : chosen.steps;
    tour = chosen;
    returnFocus = document.activeElement;
    layer.hidden = false;
    document.body.classList.add('touring');
    show(0);
  }

  card.addEventListener('click', event => {
    const action = event.target.closest('[data-tour]')?.dataset.tour;
    if (action === 'skip') close();
    if (action === 'back' && index > 0) show(index - 1);
    if (action === 'next') { if (index < steps.length - 1) show(index + 1); else close(); }
  });
  layer.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); card.querySelector('[data-tour="next"]').click(); }
    if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); show(index - 1); }
    if (event.key === 'Tab') {
      const items = [...card.querySelectorAll('button')];
      const position = items.indexOf(document.activeElement);
      event.preventDefault();
      items[(position + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  });
  addEventListener('resize', () => { if (!layer.hidden) place(); });
  return {start, close, get open() { return !layer.hidden; }};
}
