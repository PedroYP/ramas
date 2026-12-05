import {FamilyRepository} from './repository.js';
import {identityFields} from './editor.js';

const familyStore = {demo:'ramas_v1_family_rosa', personal:'ramas_v1_family_personal'};
const inboxPrefix = {demo:'ramas_v1_inbox_', personal:'ramas_personal_v1_inbox_'};

export class FamilyWorkspaces {
  constructor(openStore, preferences, persistence) {
    this.openStore = openStore;
    this.preferences = preferences;
    this.persistence = persistence;
    this.repo = null;
    this.hasPersonal = false;
  }

  async init() {
    if (this.repo) return this.state(await this.repo.refresh());
    const saved = await this.preferences.read();
    this.hasPersonal = Boolean(saved?.hasPersonal);
    return this.switchTo(saved?.active === 'personal' ? 'personal' : 'demo');
  }

  state(value) {
    return {...value, hasPersonal:this.hasPersonal};
  }

  async switchTo(target, owner) {
    if (!Object.hasOwn(familyStore, target)) throw new Error('Choose an available family tree.');
    if (owner) {
      identityFields(owner);
      if (target !== 'personal' || this.hasPersonal) throw new Error('A personal tree already exists on this device.');
    }
    if (this.repo?.workspace === target) return this.state(await this.repo.refresh());
    const db = await this.openStore(familyStore[target]);
    const next = new FamilyRepository(db, id => this.openStore(inboxPrefix[target] + id), this.persistence, target);
    try {
      // Creation commits the owner and graph marker together. A retry after an
      // interrupted preference write reopens that tree without replacing it.
      const result = owner && !next.hasCase() ? await next.createTree(owner) : await next.init();
      const hasPersonal = target === 'personal' || this.hasPersonal;
      if (this.repo || owner) await this.preferences.write({active:target, hasPersonal});
      this.repo?.db.free();
      this.repo = next;
      this.hasPersonal = hasPersonal;
      return this.state(result);
    } catch (error) {
      db.free();
      throw error;
    }
  }
}
