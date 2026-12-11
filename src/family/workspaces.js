import {FamilyRepository} from './repository.js';
import {identityFields} from './editor.js';
import {PUBLISHED_FAMILIES} from './published/index.js';

// The guided example and the first personal tree keep their original OPFS names.
// Later trees (a caregiver's relatives, a clinician's patient families) each get a
// store and a set of recipient inboxes of their own.
const LEGACY = {
  demo:{store:'ramas_v1_family_rosa', inbox:'ramas_v1_inbox_', kind:'demo'},
  personal:{store:'ramas_v1_family_personal', inbox:'ramas_personal_v1_inbox_', kind:'personal'},
};
const ROLES = new Set(['self', 'caregiver', 'clinician']);
// Real families from published case reports: example trees like Rosa's, one store each.
const PUBLISHED = new Map(PUBLISHED_FAMILIES.map(family => ['pub-' + family.id, family]));
export const EXAMPLES = PUBLISHED_FAMILIES.map(family => ({id:'pub-' + family.id, title:family.title, country:family.country,
  gene:family.paper.gene, syndrome:family.paper.syndrome, year:family.source.year}));
const isExample = id => id === 'demo' || PUBLISHED.has(id);

function storesFor(id) {
  if (LEGACY[id]) return LEGACY[id];
  if (PUBLISHED.has(id)) {
    const key = id.replace(/[^a-z0-9]+/g, '_');
    return {store:'ramas_v1_family_' + key, inbox:'ramas_' + key + '_inbox_', kind:'published', seed:PUBLISHED.get(id)};
  }
  if (!/^t-[a-f0-9]{8,32}$/.test(id)) throw new Error('Choose an available family tree.');
  return {store:'ramas_v1_family_' + id.replace('-', '_'), inbox:'ramas_' + id.replace('-', '_') + '_inbox_', kind:'personal'};
}

function treeDetails({title, role = 'self'} = {}, owner) {
  const name = String(title ?? '').trim() || owner.name + '’s family';
  if (name.length > 80 || /[\x00-\x1f\x7f]/.test(name)) throw new Error('Enter a family name of up to 80 characters.');
  if (!ROLES.has(role)) throw new Error('Choose whose family tree this is.');
  return {title:name, role};
}

export class FamilyWorkspaces {
  constructor(openStore, preferences, persistence) {
    this.openStore = openStore;
    this.preferences = preferences;
    this.persistence = persistence;
    this.repo = null;
    this.active = null;
    this.trees = [];
  }

  get hasPersonal() {
    return this.trees.length > 0;
  }

  async init() {
    if (this.repo) return this.state(await this.repo.refresh());
    const saved = await this.preferences.read();
    this.trees = Array.isArray(saved?.trees) ? saved.trees
      : saved?.hasPersonal ? [{id:'personal', title:'My family', role:'self', created:null}] : [];
    const active = saved?.active && (isExample(saved.active) || this.trees.some(tree => tree.id === saved.active)) ? saved.active : 'demo';
    return this.switchTo(active);
  }

  state(value) {
    return {...value, hasPersonal:this.hasPersonal, treeId:this.active, trees:this.trees.map(tree => ({...tree})), examples:EXAMPLES};
  }

  async remember() {
    await this.preferences.write({active:this.active, hasPersonal:this.hasPersonal, trees:this.trees});
  }

  // Kept for earlier callers: switchTo('personal', owner) creates the first personal tree.
  async switchTo(target, owner) {
    if (owner) return this.createTree({...owner, id:target === 'personal' ? 'personal' : undefined});
    if (!isExample(target) && !this.trees.some(tree => tree.id === target)) {
      throw new Error(target === 'personal' ? 'Create a personal tree on this device first.' : 'Choose an available family tree.');
    }
    if (this.repo && this.active === target) return this.state(await this.repo.refresh());
    return this.open(target);
  }

  async open(target, owner) {
    const {store, inbox, kind, seed = null} = storesFor(target);
    const db = await this.openStore(store);
    const next = new FamilyRepository(db, id => this.openStore(inbox + id), this.persistence, kind, seed);
    try {
      // Creation commits the owner and graph marker together. A retry after an
      // interrupted preference write reopens that tree without replacing it.
      const result = owner && !next.hasCase() ? await next.createTree(owner) : await next.init();
      this.repo?.db.free();
      this.repo = next;
      this.active = target;
      await this.remember();
      return this.state(result);
    } catch (error) {
      db.free();
      throw error;
    }
  }

  async createTree(input) {
    const owner = identityFields(input);
    const details = treeDetails(input, owner);
    const legacyFree = !this.trees.some(tree => tree.id === 'personal');
    if (input.id === 'personal' && !legacyFree) throw new Error('A personal tree already exists on this device.');
    const id = input.id === 'personal' || legacyFree ? 'personal' : 't-' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const entry = {id, ...details, created:new Date().toISOString()};
    this.trees = [...this.trees.filter(tree => tree.id !== id), entry];
    try {
      return await this.open(id, input);
    } catch (error) {
      this.trees = this.trees.filter(tree => tree.id !== id);
      throw error;
    }
  }

  // A new tree from a pedigree (the intake assistant): its own store, seeded once.
  async createTreeFromPedigree(pedigree, {title, role = 'clinician'} = {}) {
    const details = treeDetails({title:title || pedigree.title, role}, {name:'Family'});
    const id = 't-' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    this.trees = [...this.trees, {id, ...details, created:new Date().toISOString()}];
    try {
      const {store, inbox} = storesFor(id);
      const db = await this.openStore(store);
      const next = new FamilyRepository(db, key => this.openStore(inbox + key), this.persistence, 'personal', pedigree);
      let result;
      try { result = await next.init(); } catch (error) { db.free(); throw error; }
      this.repo?.db.free();
      this.repo = next;
      this.active = id;
      await this.remember();
      return this.state(result);
    } catch (error) {
      this.trees = this.trees.filter(tree => tree.id !== id);
      throw error;
    }
  }

  async renameTree(id, input) {
    const tree = this.trees.find(item => item.id === id);
    if (!tree) throw new Error('Choose an available family tree.');
    Object.assign(tree, treeDetails({title:input.title, role:input.role ?? tree.role}, {name:tree.title}));
    await this.remember();
    return this.state(await this.repo.refresh());
  }
}
