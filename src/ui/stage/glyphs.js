// A small visual vocabulary. Cancers use the awareness-ribbon colors patient
// organizations use; diabetes uses the IDF blue circle; heart disease a heart;
// stroke a brain; cholesterol a droplet; high blood pressure a gauge; hereditary
// syndromes a DNA helix.
// People carry a badge for their role in the cascade.
import { CONDITION_CATALOG } from '../../family/catalog.js';

const PATHS = {
  ribbon:'<path d="M12 2.8c-2.4 0-4 2-3.4 4.3.4 1.7 1.4 3.3 2.2 4.6L6.3 20l2.7 1 3-5.4 3 5.4 2.7-1-4.5-8.3c.8-1.3 1.8-2.9 2.2-4.6C16 4.8 14.4 2.8 12 2.8Zm0 2.3c1 0 1.6.9 1.3 1.9-.3.9-.7 1.8-1.3 2.8-.6-1-1-1.9-1.3-2.8-.3-1 .3-1.9 1.3-1.9Z"/>',
  heart:'<path d="M12 20.6s-7.6-4.6-7.6-10.2A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 7.6 2.9c0 5.6-7.6 10.2-7.6 10.2Z"/>',
  brain:'<path d="M9.2 3.6A3 3 0 0 0 6.3 6a3 3 0 0 0-2.1 4.8 3 3 0 0 0 1 4.9 3 3 0 0 0 3.2 3.5h1.2V3.6Zm5.6 0A3 3 0 0 1 17.7 6a3 3 0 0 1 2.1 4.8 3 3 0 0 1-1 4.9 3 3 0 0 1-3.2 3.5h-1.2V3.6Z"/>',
  droplet:'<path d="M12 2.8s-6.2 6.8-6.2 11.4a6.2 6.2 0 0 0 12.4 0C18.2 9.6 12 2.8 12 2.8Z"/>',
  circle:'<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="3.2"/>',
  helix:'<path d="M7 3c0 4.3 10 4.8 10 9s-10 4.7-10 9M17 3c0 4.3-10 4.8-10 9s10 4.7 10 9M8.6 6.2h6.8M8.6 17.8h6.8M10.4 12h3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  flag:'<path d="M6 21V3.5M6 4.5h11l-2.4 3.8L17 12H6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>',
  envelope:'<rect x="3.5" y="6" width="17" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4.5 7.5 7.5 6 7.5-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  question:'<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8v.6M12 16.9v.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  outside:'<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 12h8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  adoptive:'<path d="M12 19.5s-6.6-4-6.6-8.9A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 6.6 2.6c0 4.9-6.6 8.9-6.6 8.9Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 10.8v5M9.5 13.3h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  rings:'<circle cx="9.3" cy="12.5" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="14.7" cy="12.5" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  gauge:'<path d="M4.2 16a8 8 0 1 1 15.6 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="m12 15.5 4-5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="15.5" r="1.8"/>',
  flower:'<circle cx="12" cy="7.2" r="3.2"/><circle cx="16.6" cy="10.6" r="3.2"/><circle cx="14.8" cy="16" r="3.2"/><circle cx="9.2" cy="16" r="3.2"/><circle cx="7.4" cy="10.6" r="3.2"/><circle cx="12" cy="12.2" r="2.6" fill="#07110e"/>',
  memorial:'<path d="M7 20V9.5a5 5 0 0 1 10 0V20M5 20h14M12 9v5M10 11h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
};

export const STATUS_GLYPH = {index:'flag', eligible:'envelope', incomplete:'question', outside:'outside'};
export const SIGNAL_GLYPH = {
  'ascvd-premature-fdr':['heart', '#ff4d6d'], 'crc-fdr':['ribbon', '#3f6fd8'], 'hboc-fhs7':['helix', '#ff6fae'],
  'lynch-amsterdam-ii':['helix', '#4f7bff'], 't2d-fdr':['circle', '#4da3ff'],
};

export function conditionLook(id) {
  const item = CONDITION_CATALOG.find(condition => condition.id === id);
  return {icon:item?.icon ?? 'ribbon', color:item?.color ?? '#ff3dcb', label:item?.label ?? id};
}

// Filled shapes take the fill color; line glyphs use currentColor.
export function glyph(name, color = 'currentColor', size = 16, title = '') {
  const body = PATHS[name] ?? PATHS.ribbon;
  const filled = ['ribbon', 'heart', 'brain', 'droplet'].includes(name);
  return `<svg class="glyph glyph-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" ${title ? `role="img" aria-label="${title.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"'} style="color:${color}" ${filled ? `fill="${color}"` : 'fill="none"'}>${title ? `<title>${title}</title>` : ''}${body}</svg>`;
}

export function conditionGlyph(id, size = 16, withTitle = false) {
  const {icon, color, label} = conditionLook(id);
  return glyph(icon, color, size, withTitle ? label : '');
}

// Inline glyph inside an SVG scene, centered at (x, y).
export function placeGlyph(name, color, x, y, size = 12, extra = '') {
  const filled = ['ribbon', 'heart', 'brain', 'droplet'].includes(name);
  const scale = size / 24;
  return `<g class="node-glyph" transform="translate(${x - size / 2} ${y - size / 2}) scale(${scale})" style="color:${color}" ${filled ? `fill="${color}"` : 'fill="none"'} ${extra}>${PATHS[name] ?? PATHS.ribbon}</g>`;
}
