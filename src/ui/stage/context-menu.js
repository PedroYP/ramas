import { escape as e, icon } from '../icons.js';

// The node menu: everything you can do to or from one person, where they are.
// Right click, a long press, or the context-menu key (Shift+F10) on a focused node.
export function renderNodeMenu(state, id) {
  const person = state.people.find(item => item.id === id);
  if (!person) return '';
  const name = e(person.name);
  const hasParents = state.edges.some(edge => edge.child === id || edge.parent === id);
  const item = (action, label, extra = '', glyph = '') =>
    `<button type="button" role="menuitem" data-action="${action}" data-id="${e(id)}" ${extra}>${glyph}<span>${label}</span></button>`;
  return `<div class="node-menu-head"><b>${name}</b><small>Choose an action</small></div>
    <div class="node-menu-group" role="group" aria-label="Add a relative of ${name}">
      <span class="node-menu-label">Add a relative of ${name}</span>
      ${item('node-add', 'Mother', 'data-relation="parent" data-sex="f"', icon('user', 14))}
      ${item('node-add', 'Father', 'data-relation="parent" data-sex="m"', icon('user', 14))}
      ${item('node-add', 'Son or daughter', 'data-relation="child"', icon('users', 14))}
      ${item('node-add', 'Brother or sister', 'data-relation="sibling"', icon('users', 14))}
      ${item('node-add', 'Partner', 'data-relation="partner"', icon('family', 14))}
    </div>
    <div class="node-menu-group" role="group" aria-label="Connect ${name}">
      <span class="node-menu-label">Connect to someone already here</span>
      ${item('connect-start', `${name} is their parent…`, 'data-relation="parent"', icon('route', 14))}
      ${item('connect-start', `${name} is their child…`, 'data-relation="child"', icon('route', 14))}
      ${item('connect-start', `${name} is their partner…`, 'data-relation="partner"', icon('route', 14))}
    </div>
    <div class="node-menu-group" role="group" aria-label="Edit ${name}">
      ${item('add-condition', 'Add a health condition', '', icon('pulse', 14))}
      ${item('edit-person', 'Edit details', '', icon('edit', 14))}
      ${hasParents ? item('edit-parent', 'Make a link biological or adoptive', '', icon('swap', 14)) : ''}
      ${id === state.profile ? '' : item('remove-person', `Remove ${name}`, 'class="danger-item"', icon('close', 14))}
    </div>`;
}

// Keeps the menu inside the viewport.
export function placeMenu(menu, x, y) {
  menu.style.left = '0px';
  menu.style.top = '0px';
  const {offsetWidth:width, offsetHeight:height} = menu;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - width - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - height - 8)) + 'px';
}

// The dashed line that follows the pointer while connecting two people.
export function ghostLine(svg, fromId, event) {
  const from = svg?.querySelector(`.person-node[data-id="${CSS.escape(fromId)}"]`);
  if (!from) return;
  let line = svg.querySelector('.ghost-link');
  if (!line) {
    line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('class', 'ghost-link');
    svg.append(line);
  }
  const origin = from.transform.baseVal.consolidate()?.matrix;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  line.setAttribute('x1', origin?.e ?? 0);
  line.setAttribute('y1', origin?.f ?? 0);
  line.setAttribute('x2', point.x);
  line.setAttribute('y2', point.y);
}
