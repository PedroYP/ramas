// Details for a person in the graph: a hover card with a mouse, a card on
// keyboard focus. On touch, a long press opens the node menu instead.
export function attachNodeCards(root, describe) {
  const card = document.createElement('div');
  card.className = 'node-card';
  card.id = 'node-card';
  card.setAttribute('role', 'tooltip');
  document.body.append(card);
  let lastPointer = 'mouse';
  let press = null;

  function place(node) {
    const box = node.getBoundingClientRect();
    const width = card.offsetWidth || 300;
    const right = box.right + 14 + width < innerWidth;
    card.style.left = Math.max(12, right ? box.right + 14 : box.left - width - 14) + 'px';
    card.style.top = Math.max(12, Math.min(innerHeight - card.offsetHeight - 12, box.top - 8)) + 'px';
  }
  function show(node, sheet = false) {
    const html = describe(node.dataset.id);
    if (!html) return hide();
    card.innerHTML = html + (sheet ? '<button class="card-close" type="button" aria-label="Close details">×</button>' : '');
    card.classList.toggle('sheet', sheet);
    card.setAttribute('role', sheet ? 'dialog' : 'tooltip');
    if (sheet) card.setAttribute('aria-label', 'Person details');
    else place(node);
    card.classList.add('open');
  }
  function hide() {
    card.classList.remove('open', 'sheet');
  }
  const nodeOf = target => target?.closest?.('.person-node');

  root.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const node = nodeOf(event.target);
    if (node) show(node);
  });
  root.addEventListener('pointerout', event => {
    if (event.pointerType !== 'mouse') return;
    const node = nodeOf(event.target);
    if (node && !node.contains(event.relatedTarget)) hide();
  });
  root.addEventListener('focusin', event => {
    const node = nodeOf(event.target);
    if (node && lastPointer !== 'touch' && node.matches(':focus-visible')) show(node);
  });
  root.addEventListener('focusout', event => {
    if (nodeOf(event.target) && !card.classList.contains('sheet')) hide();
  });
  root.addEventListener('pointerdown', event => {
    lastPointer = event.pointerType;
    const node = nodeOf(event.target);
    // A long press opens the same menu as a right click.
    if (event.pointerType === 'touch' && node) press = setTimeout(() => {
      press = null;
      root.dispatchEvent(new CustomEvent('node-menu', {detail:{id:node.dataset.id, x:event.clientX, y:event.clientY}}));
    }, 500);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointermove']) {
    root.addEventListener(type, event => { if (type !== 'pointermove' || event.pointerType === 'touch') clearTimeout(press); });
  }
  // A tap selects the person; their details open in the panel's bottom sheet.
  card.addEventListener('click', event => { if (event.target.closest('.card-close')) hide(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  addEventListener('scroll', () => { if (!card.classList.contains('sheet')) hide(); }, {passive:true});
  return {hide};
}
