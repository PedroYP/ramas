import { ageOf } from '../family/editor.js';

// Clay artwork made for Ramas in Blender (assets-src/blender), served from public/brand.
const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
export const brandUrl = name => `${base}brand/${name}`;

export const logo = (size = 30, className = 'brand-mark brand-logo') =>
  `<img class="${className}" src="${brandUrl('logo.webp')}" width="${size}" height="${size}" alt="" decoding="async">`;

// Tría, the mascot: three clay nodes joined in a cycle, designed and animated by Astra in
// Blender (var/care-advice/mascota). Each pose is a two-second loop rendered from her
// scenes unchanged; people who ask for reduced motion get the still frame instead.
const POSES = new Set(['walk', 'strength', 'balance', 'plate', 'limit', 'care', 'pressure', 'calendar', 'doctor', 'listen', 'magnifier', 'wave', 'graph']);
export function mascot(pose, {size = 150, className = 'mascot', alt = '', animate = true} = {}) {
  const name = POSES.has(pose) ? pose : 'graph';
  const still = `<img class="${className}" src="${brandUrl(`mascot-${name}.webp`)}" width="${size}" height="${size}" alt="${alt}" loading="lazy" decoding="async">`;
  if (!animate) return still;
  return `<picture class="mascot-picture"><source srcset="${brandUrl(`mascot-${name}-anim.webp`)}" media="(prefers-reduced-motion: no-preference)">${still}</picture>`;
}

// A clay portrait by recorded sex and age: child under 13, young under 30, adult under
// 65, elder from 65. Unknown age shows an adult; deceased people use their age at death.
export function avatarStage(person, year) {
  const age = ageOf(person, year);
  return age === null ? 'adult' : age < 13 ? 'child' : age < 30 ? 'young' : age < 65 ? 'adult' : 'elder';
}
export function avatarUrl(person) {
  const sex = person.sex === 'f' ? 'f' : person.sex === 'm' ? 'm' : 'u';
  return brandUrl(`avatar-${sex}-${avatarStage(person)}.webp`);
}
export const avatarImg = (person, size = 28, className = 'avatar-img') =>
  `<img class="${className}" src="${avatarUrl(person)}" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`;
