import { escape as e, icon } from './icons.js';
import { explain } from '../family/explanations.js';
import { termText } from './terms.js';
import { conditionGlyph, glyph } from './stage/glyphs.js';

const BIO = '#2ef2d0', RULE = '#ffc447', SIGNAL = '#b6ff3b', DIM = '#9fb8ad', ONTO = '#8b6cff';
const text = (x, y, value, color = DIM, size = 11, anchor = 'middle', weight = 500) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" font-family="DM Sans Variable, system-ui, sans-serif">${e(value)}</text>`;
const person = (x, y, color = BIO, filled = false) =>
  `<circle cx="${x}" cy="${y}" r="9" fill="${filled ? color : '#07110e'}" stroke="${color}" stroke-width="2"/>`;

// Small diagrams that carry the rule's numbers, so the criterion reads at a glance.
const FIGURES = {
  amsterdam:() => `<svg viewBox="0 0 300 130" role="img" aria-label="Three relatives with Lynch-related cancers across two generations, one before age 50">
    ${text(40, 20, '3', RULE, 26, 'middle', 700)}${text(40, 38, 'relatives', DIM, 10)}
    ${text(150, 20, '2', RULE, 26, 'middle', 700)}${text(150, 38, 'generations', DIM, 10)}
    ${text(260, 20, '1', RULE, 26, 'middle', 700)}${text(260, 38, 'before 50', DIM, 10)}
    <path d="M150 62 V80 M110 80 H190 M110 80 V98 M190 80 V98" stroke="${BIO}" stroke-width="2" fill="none"/>
    ${person(150, 62, RULE, true)}${person(110, 106, RULE, true)}${person(190, 106, RULE, true)}
    ${text(222, 110, 'age 46', SIGNAL, 10, 'start')}${text(56, 66, 'generation 1', DIM, 9, 'start')}${text(56, 110, 'generation 2', DIM, 9, 'start')}</svg>`,
  fhs7:() => `<svg viewBox="0 0 300 120" role="img" aria-label="Seven questions; one yes is enough for a referral">
    ${Array.from({length:7}, (_, i) => `<rect x="${14 + i * 40}" y="22" width="30" height="30" rx="7" fill="#07110e" stroke="${i === 2 ? SIGNAL : '#25493d'}" stroke-width="2"/>${text(29 + i * 40, 42, i === 2 ? 'yes' : 'no', i === 2 ? SIGNAL : DIM, 10, 'middle', 650)}${text(29 + i * 40, 66, 'Q' + (i + 1), DIM, 9)}`).join('')}
    ${text(150, 100, 'One “yes” → ask about genetic counseling', SIGNAL, 12, 'middle', 650)}</svg>`,
  ascvd:() => `<svg viewBox="0 0 300 120" role="img" aria-label="Premature means before 55 in men and before 65 in women">
    ${text(10, 30, 'Man', DIM, 11, 'start', 650)}<rect x="60" y="20" width="${55 * 2.6}" height="14" rx="7" fill="#ff4d6d"/>${text(60 + 55 * 2.6 + 6, 31, 'before 55', '#ff8fa3', 11, 'start')}
    ${text(10, 66, 'Woman', DIM, 11, 'start', 650)}<rect x="60" y="56" width="${65 * 2.6 - 40}" height="14" rx="7" fill="#ff4d6d"/>${text(60 + 65 * 2.6 - 34, 67, 'before 65', '#ff8fa3', 11, 'start')}
    ${text(150, 104, 'in a parent, brother, sister or child', DIM, 11)}</svg>`,
  crc:() => `<svg viewBox="0 0 300 120" role="img" aria-label="Start colonoscopy at 40 or 10 years before the youngest diagnosis, then every 5 years">
    <line x1="20" y1="60" x2="285" y2="60" stroke="#25493d" stroke-width="2"/>
    ${[30, 40, 50, 60].map(age => `<line x1="${20 + (age - 25) * 6.5}" y1="55" x2="${20 + (age - 25) * 6.5}" y2="65" stroke="#25493d"/>${text(20 + (age - 25) * 6.5, 82, String(age), DIM, 10)}`).join('')}
    <circle cx="${20 + 12 * 6.5}" cy="60" r="7" fill="${SIGNAL}"/>${text(20 + 12 * 6.5, 40, 'start at 37', SIGNAL, 11, 'middle', 650)}
    ${[42, 47, 52].map(age => `<circle cx="${20 + (age - 25) * 6.5}" cy="60" r="4" fill="${BIO}"/>`).join('')}
    <circle cx="${20 + 22 * 6.5}" cy="60" r="7" fill="none" stroke="${RULE}" stroke-width="2"/>${text(20 + 22 * 6.5, 40, 'father 47', RULE, 11)}
    ${text(150, 108, '10 years before the youngest case (or 40), then every 5 years', DIM, 10)}</svg>`,
  t2d:() => `<svg viewBox="0 0 300 120" role="img" aria-label="Test from age 35, or earlier with overweight and a risk factor">
    ${glyph('circle', '#4da3ff', 38).replace('<svg', '<svg x="16" y="18"')}
    ${text(70, 34, 'Everyone from age 35', SIGNAL, 12, 'start', 650)}
    ${text(70, 62, 'Earlier: BMI ≥ 25 (≥ 23 Asian ancestry)', DIM, 11, 'start')}
    ${text(70, 80, '+ a parent, sibling or child with diabetes', DIM, 11, 'start')}
    ${text(70, 98, '  or a higher-risk ancestry', DIM, 11, 'start')}</svg>`,
  cascade:() => `<svg viewBox="0 0 300 120" role="img" aria-label="A notice travels only along biological links, up to second-degree relatives">
    <path d="M150 30 V58 M150 58 H90 M150 58 H210 M90 58 V86 M210 58 V86" stroke="${BIO}" stroke-width="2.5" fill="none"/>
    <path d="M150 30 H250" stroke="#c4b5ff" stroke-width="2" stroke-dasharray="3 4"/>
    ${person(150, 30, BIO, true)}${person(90, 86)}${person(210, 86)}${person(250, 30, '#5b6b73')}
    ${text(150, 14, 'index person', BIO, 10)}${text(250, 14, 'partner: no notice', DIM, 9)}
    ${text(150, 112, 'Notices follow biological links, up to second degree, with consent', DIM, 10)}</svg>`,
  'layer-1':() => FIGURES.cascade(),
  'layer-3':() => `<svg viewBox="0 0 300 120" role="img" aria-label="IS_A groups conditions; PREDISPOSES_TO links a syndrome to the cancers it raises">
    <rect x="16" y="14" width="120" height="26" rx="13" fill="#07110e" stroke="#ff4d6d"/>${text(76, 31, 'Heart disease', '#ff8fa3', 11)}
    <rect x="16" y="80" width="120" height="26" rx="13" fill="#07110e" stroke="${ONTO}"/>${text(76, 97, 'ASCVD (group)', '#c4b5ff', 11)}
    <path d="M76 40 V78" stroke="${ONTO}" stroke-width="2" marker-end="url(#a)"/>${text(84, 64, 'IS_A', '#c4b5ff', 10, 'start', 700)}
    <rect x="166" y="14" width="120" height="26" rx="13" fill="#07110e" stroke="#4f7bff"/>${text(226, 31, 'Lynch syndrome', '#9fb6ff', 11)}
    <rect x="166" y="80" width="120" height="26" rx="13" fill="#07110e" stroke="#3f6fd8"/>${text(226, 97, 'Colorectal cancer', '#9fb6ff', 11)}
    <path d="M226 40 V78" stroke="#4f7bff" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#a)"/>${text(234, 64, 'PREDISPOSES_TO', '#9fb6ff', 9, 'start', 700)}
    <defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8z" fill="${DIM}"/></marker></defs></svg>`,
};

export function renderLearn(key) {
  const card = explain(key);
  const seen = new Set();
  if (!card) return `<p class="readout-note">No explanation is available for this item yet.</p>`;
  const kindLabel = {condition:'Condition', rule:'Rule', guideline:'Guideline', layer:'Graph layer', advice:'Care advice'}[card.kind];
  const head = card.glyph ? conditionGlyph(card.glyph, 34) : card.kind === 'rule' ? glyph('helix', RULE, 30)
    : card.kind === 'guideline' ? icon('book', 26) : card.kind === 'advice' ? icon('leaf', 26) : icon('layers', 26);
  const figure = card.figure && FIGURES[card.figure] ? `<figure class="learn-figure">${FIGURES[card.figure]()}</figure>` : '';
  return `<article class="learn-card" aria-labelledby="learn-title">
    <button class="link-button learn-back" data-action="learn-back">${icon('arrow', 13)} Back</button>
    <header class="learn-head"><span class="learn-icon">${head}</span><span><small>${kindLabel}</small><h3 id="learn-title">${e(card.title)}</h3></span></header>
    ${figure}
    <section><h4>In plain words</h4><p>${termText(card.what, seen)}</p>${card.family ? `<p>${termText(card.family, seen)}</p>` : ''}</section>
    <section><h4>How Ramas uses it</h4><p>${termText(card.ramas, seen)}</p></section>
    <details class="clinician-notes learn-clinicians"><summary>${icon('book', 12)} For clinicians</summary>
      <ul class="learn-pro">${card.pro.map(item => `<li>${e(item)}</li>`).join('')}</ul>
      ${card.cypher ? `<pre class="learn-cypher"><code>${e(card.cypher)}</code></pre>` : ''}</details>
    ${card.sources.length ? `<section><h4>Sources</h4><ul class="learn-sources">${card.sources.map(item =>
      `<li><a href="${e(item.url)}" target="_blank" rel="noopener noreferrer">${e(item.title)} ${icon('external', 11)}</a></li>`).join('')}</ul></section>` : ''}
    <p class="learn-note">${icon('info', 12)} Educational information, not medical advice. Ramas rules transcribe published criteria and have not been clinically reviewed.</p>
  </article>`;
}
