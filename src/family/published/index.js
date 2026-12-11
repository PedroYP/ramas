// Real families from open-access case reports (CC BY), transcribed fact by fact with their
// sources. They open in Ramas as example trees, next to Rosa's fictional family, and the
// harness in eval/published checks that Ramas finds what the clinicians found.
import cai from './cai-2026.js';
import klancar from './klancar-2020.js';
import momma from './momma-2019.js';
import jia from './jia-2018.js';
import li from './li-2019.js';
import palmirotta from './palmirotta-2018.js';
import jin from './jin-2019.js';

export const PUBLISHED_FAMILIES = [cai, klancar, momma, jia, li, palmirotta, jin];
export const publishedFamily = id => PUBLISHED_FAMILIES.find(item => item.id === id) ?? null;
