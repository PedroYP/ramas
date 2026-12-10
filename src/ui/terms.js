// Marks acronyms and technical terms in a piece of text so a reader can ask what
// they mean. termText() returns escaped HTML; attachTerms() shows the explanation
// in a bubble on hover, keyboard focus or tap, and hides it on Escape or elsewhere.
import { escape as e } from './icons.js';
import { GLOSSARY_TERMS, glossaryEntry } from '../family/glossary.js';

const pattern = new RegExp(`(?<![\\w/-])(${GLOSSARY_TERMS.map(term => term.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')})(?![\\w/-])`, 'g');

// Marks the first use of each entry in `text`; `seen` can carry over between calls
// so a whole panel explains each term once.
export function termText(text, seen = new Set()) {
  const escaped = e(text ?? '');
  return escaped.replace(pattern, match => {
    const entry = glossaryEntry(match);
    if (!entry || seen.has(entry.short)) return match;
    seen.add(entry.short);
    return `<abbr class="term" tabindex="0" data-term="${e(match)}" aria-label="${e(match)}: ${e(entry.short)}">${match}</abbr>`;
  });
}

export function attachTerms(root = document) {
  const tip = document.createElement('div');
  tip.className = 'term-tip';
  tip.id = 'term-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let current = null;
  function show(target) {
    const entry = glossaryEntry(target.dataset.term);
    if (!entry) return;
    current = target;
    tip.innerHTML = `<b>${e(entry.short)}</b><span>${e(entry.plain)}</span>`;
    tip.hidden = false;
    target.setAttribute('aria-describedby', 'term-tip');
    const box = target.getBoundingClientRect();
    const width = Math.min(300, innerWidth - 24);
    tip.style.width = width + 'px';
    const left = Math.max(12, Math.min(innerWidth - width - 12, box.left + box.width / 2 - width / 2));
    const below = box.bottom + 8 + tip.offsetHeight < innerHeight;
    tip.style.left = left + 'px';
    tip.style.top = (below ? box.bottom + 8 : Math.max(8, box.top - tip.offsetHeight - 8)) + 'px';
  }
  function hide() {
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    tip.hidden = true;
  }
  const termOf = target => target?.closest?.('abbr.term');
  root.addEventListener('pointerover', event => { if (event.pointerType === 'mouse' && termOf(event.target)) show(termOf(event.target)); });
  root.addEventListener('pointerout', event => { if (event.pointerType === 'mouse' && termOf(event.target) && !termOf(event.relatedTarget)) hide(); });
  root.addEventListener('focusin', event => { if (termOf(event.target)) show(termOf(event.target)); });
  root.addEventListener('focusout', event => { if (termOf(event.target)) hide(); });
  // A tap toggles the bubble; a tap anywhere else closes it.
  document.addEventListener('click', event => {
    const term = termOf(event.target);
    if (term) { if (current === term && !tip.hidden) hide(); else show(term); return; }
    if (!tip.contains(event.target)) hide();
  }, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  addEventListener('scroll', hide, {passive:true, capture:true});
  return {hide};
}
