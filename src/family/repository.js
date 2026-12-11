import {CATALOG_STATEMENTS, RECORDABLE_CONDITIONS, RULES as RULE_CATALOG, conditionLabel} from './catalog.js';
import {ageOf, bodyMassIndex, identityFields, prepareLink, observationFields, profileFields} from './editor.js';
import {evaluateKinship} from './policy.js';
import {
  CARE_ADVICE, CARE_DIAGNOSED, CARE_FAMILY, CARE_RISK_FACTORS, CARE_RULES, CASE_EVIDENCE, CONDITION_SEARCH, CONDITIONS, EDGES, KINSHIP_PATHS, OWN_HISTORY, OWN_RISK_FACTORS, PARTNERS, PEOPLE, RULES,
  SIGNAL_EVIDENCE, TOGGLE_FILIATION, UNDIRECTED_PATHS, classify, query, read, transaction,
} from './queries.js';
import {CONDITION_LABEL, DEMO_EXTENSION_QUERIES, DEMO_HISTORY_QUERY, FAMILY_CASE_VERSION, GUIDELINE_TITLE, SEED_QUERY} from './seed.js';
import {PEDIGREE_PEOPLE, PUBLICATION_QUERY, pedigreeStatements, sealStatement} from './pedigree.js';
import {evaluateSignals} from './signals.js';
import {recommendCare} from './care.js';

const MARKER = "MATCH (c:DemoCase {id:'ramas-family'}) RETURN c.version AS version, c.catalogVersion AS catalogVersion";
// Bump when catalog.js changes so existing devices refresh their clinical layers.
const CATALOG_VERSION = 5;
const CASCADE_CONDITIONS = new Map(RULE_CATALOG.filter(rule => rule.tier === 'cascade').map(rule => [rule.triggeredBy, rule]));
const OBSERVATIONS = `MATCH (p:Person)-[:REPORTED_HISTORY]->(o:HealthObservation)
RETURN o.id AS id, p.id AS personId, o.condition AS condition, o.source AS source,
       o.onsetAge AS onsetAge, o.visible AS visible, o.privateRequest AS privateRequest ORDER BY o.id`;

const FAMILY_NOTICE = Object.freeze({
  id:'family-education-v1',
  message:'A family member has shared a history of familial hypercholesterolemia. You can ask a healthcare professional what this family history means for you.',
  source:'https://www.cdc.gov/cascade-testing/about/index.html',
});
// The named wording follows the index person's condition; the general wording never names it.
function noticeOptions(evidence) {
  const named = evidence?.notice ? {...FAMILY_NOTICE, message:evidence.notice} : FAMILY_NOTICE;
  return [
    {value:'condition', label:'Name the condition', notice:named},
    {value:'general', label:'Keep the condition private', notice:{
      id:FAMILY_NOTICE.id,
      message:'A family member would like to start a conversation about family health history. You can choose what to discuss with your family or a healthcare professional.',
      source:'https://www.cdc.gov/family-health-history/about/index.html',
    }},
  ];
}
const INBOX_SETTINGS = "MATCH (s:InboxSettings {id:'education'}) RETURN s.muted AS muted";
const MAIL = 'MATCH (n:EducationalNotice) RETURN n.id AS id, n.message AS message, n.source AS source';
const NOTICES = `
MATCH (s:Person {id:$subject})-[n:NOTICE]->(recipient:Person)
RETURN recipient.id AS recipientId, n.status AS status, n.synced AS synced
ORDER BY recipientId`;
const NOTICE_CONTENT = `
MATCH (:Person {id:$subject})-[n:NOTICE]->(recipient:Person)
RETURN recipient.id AS recipientId, n.status AS status, n.synced AS synced,
       n.message AS message, n.source AS source`;

function writeInbox(inbox, authorization) {
  if (authorization?.status === 'approved') {
    // Older authorizations used the original condition-specific wording.
    const message = authorization.message ?? FAMILY_NOTICE.message;
    const source = authorization.source ?? FAMILY_NOTICE.source;
    query(inbox, 'MERGE (n:EducationalNotice {id:$id}) SET n.message=$message, n.source=$source',
      {id:FAMILY_NOTICE.id, message, source});
  } else {
    query(inbox, 'MATCH (n:EducationalNotice {id:$id}) DELETE n', {id:FAMILY_NOTICE.id});
  }
}

export class FamilyRepository {
  // openInbox opens a distinct store for this recipient. A NOTICE in the
  // personal graph is an idempotent outbox item, never a copy of the tree.
  // A 'published' workspace is an example family from a published case report: it seeds
  // itself from its pedigree (seed) on first open and resets like Rosa's example.
  constructor(db, openInbox, persistence, workspace = 'demo', seed = null, {stage = 'after'} = {}) {
    this.workspace = workspace;
    this.seed = seed;
    this.stage = stage;
    this.subject = workspace === 'demo' ? 'rosa' : 'index';
    this.db = db;
    this.openInbox = openInbox;
    this.persistence = persistence;
  }

  async init() {
    const marker = query(this.db, MARKER);
    if (!marker.length) {
      // A published example, or a tree created from a written family history.
      if (this.seed && this.workspace !== 'demo') this.seedPedigree();
      else if (this.workspace !== 'demo') throw new Error('Create a personal tree on this device first.');
      else query(this.db, SEED_QUERY);
    }
    else if (marker[0].version === 1) this.migrateLegacyCopy();
    else if (![2, 3, FAMILY_CASE_VERSION].includes(marker[0].version)) throw new Error('This version of the family case is unsupported.');
    this.ensureClinicalLayers();
    return this.refresh();
  }

  // Adds or refreshes the condition catalog, ontology and rules. Every statement is
  // idempotent and leaves people, history, consent and notices untouched. The
  // version marker advances last, so an interrupted upgrade resumes on next open.
  ensureClinicalLayers() {
    const marker = query(this.db, MARKER)[0];
    if (marker.version === FAMILY_CASE_VERSION && marker.catalogVersion === CATALOG_VERSION) return;
    for (const statement of CATALOG_STATEMENTS) query(this.db, statement);
    if (this.workspace === 'demo') {
      query(this.db, DEMO_HISTORY_QUERY);
      for (const statement of DEMO_EXTENSION_QUERIES) query(this.db, statement);
    }
    query(this.db, "MATCH (c:DemoCase {id:'ramas-family'}) SET c.version = $version, c.catalogVersion = $catalog",
      {version:FAMILY_CASE_VERSION, catalog:CATALOG_VERSION});
  }

  // The family from its published pedigree, then the clinical layers, then the proband's
  // syndrome (confirmed by the published test, or still unknown at stage 'before').
  seedPedigree() {
    for (const statement of pedigreeStatements(this.seed, {stage:this.stage})) query(this.db, statement);
    this.ensureClinicalLayers();
    // Only a published test confirms a syndrome; a tree written from text starts unconfirmed.
    query(this.db, sealStatement(this.seed, this.workspace === 'published' ? {stage:this.stage} : {stage:this.stage, confirmed:false}));
  }

  requirePersonal() {
    if (this.workspace !== 'personal') throw new Error('Open your own tree to edit its relationships.');
  }

  hasCase() {
    return query(this.db, MARKER).length > 0;
  }

  async createTree(input) {
    this.requirePersonal();
    if (query(this.db, MARKER).length) throw new Error('A personal tree already exists on this device.');
    const person = {...identityFields(input), ...profileFields(input)};
    query(this.db, `CREATE (:DemoCase {id:'ramas-family',version:$version}),
      (p:Person {id:$subject,name:$name,sex:$sex,generation:0,birthYear:$birthYear,deceased:$deceased,
        ageAtDeath:$ageAtDeath,ancestry:$ancestry,heightCm:$heightCm,weightKg:$weightKg}),
      (c:Condition {id:'fh',label:$condition}),
      (g:Guideline {id:'fh-contact-v1',title:$title,url:$url}),
      (p)-[:HAS {source:'unrecorded',confirmed:false}]->(c),
      (c)-[:EDUCATIONAL_SOURCE]->(g)`, {
      ...person, subject:this.subject, version:FAMILY_CASE_VERSION, condition:CONDITION_LABEL,
      title:GUIDELINE_TITLE, url:FAMILY_NOTICE.source,
    });
    this.ensureClinicalLayers();
    return this.refresh();
  }

  // Tier 2: family history signals for one person. One Cypher statement crosses
  // the rule, ontology, history and kinship layers; signals.js applies thresholds
  // read from the rule nodes.
  // year: compute ages for a fixed year (the stored demo answers); defaults to the current one.
  getSignals(subject = this.subject, {year} = {}) {
    const people = read(this.db, PEOPLE);
    if (!people.some(person => person.id === subject)) throw new Error('Choose someone in this tree.');
    const edges = read(this.db, EDGES);
    const params = {subject};
    const start = performance.now();
    const rows = read(this.db, SIGNAL_EVIDENCE, params);
    const elapsedMs = performance.now() - start;
    const relationships = evaluateKinship({subject, people, edges, paths:read(this.db, KINSHIP_PATHS, params)}).candidates;
    const row = people.find(person => person.id === subject);
    const parents = edges.filter(edge => edge.child === subject);
    const context = {
      age:ageOf(row, year), bmi:bodyMassIndex(row), ancestry:row.ancestry ?? [],
      // Only adoptive parents recorded: no biological route can carry family history.
      adoptiveOnly:parents.length > 0 && parents.every(edge => edge.kind === 'adoptive'),
    };
    const signals = evaluateSignals({
      subject, people, edges, relationships, rows, own:read(this.db, OWN_HISTORY, params), ownFactors:read(this.db, OWN_RISK_FACTORS, params),
      rules:read(this.db, RULES), conditions:read(this.db, CONDITIONS), person:context,
    });
    return {subject, signals, context, rows, query:SIGNAL_EVIDENCE.trim(), params, rowCount:rows.length, elapsedMs, plan:classify(this.db, SIGNAL_EVIDENCE, params)};
  }

  // Layer 5, care: general advice from official sources, ranked by the paths that lead
  // to it from this person (their diagnoses, their signals, risk factors, close relatives).
  getCare(subject = this.subject, {year} = {}) {
    const people = read(this.db, PEOPLE);
    const row = people.find(person => person.id === subject);
    if (!row) throw new Error('Choose someone in this tree.');
    // Advice is for the living.
    if (row.deceased) return [];
    const params = {subject};
    const signals = this.getSignals(subject, {year}).signals;
    const kinship = this.getKinship(subject);
    const state = this.getState();
    const activeRules = new Map(signals.filter(item => item.verdict === 'signal').map(item => [item.id,
      {why:item.headline, basis:(item.evidence || []).some(entry => !entry.self) ? 'family' : 'risk'}]));
    // A relative in scope of the index person's confirmed condition is part of its cascade.
    const index = state.people.find(person => person.id === state.profile);
    if (state.evidence?.confirmed && state.candidates.some(person => person.id === subject)) {
      activeRules.set(state.evidence.rule, {why:`${index?.name ?? 'A relative'} has a confirmed ${state.evidence.condition.toLowerCase()}`, basis:'family'});
    }
    const diagnosed = new Set(state.observations.filter(item => item.personId === subject && !item.privateRequest).map(item => item.condition));
    if (subject === state.profile && state.evidence?.confirmed) diagnosed.add(state.evidence.conditionId);
    const labels = new Map(read(this.db, CONDITIONS).map(item => [item.condition?.id ?? item.id, item.condition?.label ?? item.label]));
    return recommendCare({
      advice:read(this.db, CARE_ADVICE), diagnosedRows:read(this.db, CARE_DIAGNOSED, params), riskRows:read(this.db, CARE_RISK_FACTORS, params),
      ruleRows:read(this.db, CARE_RULES), familyRows:read(this.db, CARE_FAMILY), activeRules,
      firstDegree:new Map(kinship.candidates.filter(item => item.degree === 1).map(item => [item.id, {relationship:item.relationship, name:item.name}])),
      person:{age:ageOf(row, year), sex:row.sex ?? null, diagnosed}, labels,
    });
  }

  // The clinical layers as data, for the layered view and for inspection.
  getLayers() {
    return {conditions:read(this.db, CONDITIONS), rules:read(this.db, RULES)};
  }

  // Full-text search inside Relate, tolerant of typos; falls back to names.
  searchConditions(text) {
    const term = String(text ?? '').trim();
    if (!term) return [];
    try {
      const fuzzy = term.split(/\s+/).map(word => word.replace(/[^\p{L}\p{N}-]/gu, '')).filter(Boolean)
        .map(word => word.length > 3 ? word + '~' : word + '*').join(' ');
      return read(this.db, CONDITION_SEARCH, {text:fuzzy});
    } catch {
      const lower = term.toLowerCase();
      return RECORDABLE_CONDITIONS.filter(item => [item.label, ...item.aliases].some(name => name.toLowerCase().includes(lower)))
        .map(item => ({id:item.id, label:item.label, score:null}));
    }
  }

  getRelationships(subject) {
    return this.getKinship(subject).candidates;
  }

  // Both sides of the kinship rule for one person: who is in scope, and why the rest is not.
  getKinship(subject) {
    const people = read(this.db, PEOPLE);
    if (!people.some(person => person.id === subject)) throw new Error('Choose someone in this tree.');
    return evaluateKinship({
      subject, people, edges:read(this.db, EDGES), paths:read(this.db, KINSHIP_PATHS, {subject})
    });
  }

  inspectTraversal(mode) {
    if (mode !== 'ramas' && mode !== 'naive') throw new Error('Choose a supported family traversal.');
    const statement = mode === 'naive' ? UNDIRECTED_PATHS : KINSHIP_PATHS;
    const params = {subject:this.subject};
    const start = performance.now();
    const rows = read(this.db, statement, params);
    const elapsedMs = performance.now() - start;
    const results = mode === 'naive' ? rows : evaluateKinship({
      subject:this.subject, paths:rows, people:read(this.db, PEOPLE), edges:read(this.db, EDGES)
    }).candidates;
    return {mode, results, rows, query:statement, params, rowCount:rows.length, elapsedMs, plan:classify(this.db, statement, params)};
  }

  async addPerson(input) {
    const identity = {...identityFields(input), ...profileFields(input)};
    const id = crypto.randomUUID();
    if (input.relation === 'sibling') return this.addSibling(input, identity, id);
    const {pattern, generation} = prepareLink(this.getState(), id, input);
    // Create both the person and their link as a single Relate write.
    query(this.db, `MATCH (relative:Person {id:$relativeTo})
      CREATE (person:Person {id:$id,name:$name,sex:$sex,generation:$generation,birthYear:$birthYear,deceased:$deceased,
        ageAtDeath:$ageAtDeath,ancestry:$ancestry,heightCm:$heightCm,weightKg:$weightKg}), ` + pattern,
      {...identity, id, generation, relativeTo:input.relativeTo, kind:input.kind ?? 'biological'});
    return {...await this.refresh(), createdPersonId:id};
  }

  // A sibling joins through the parents already recorded: both for a full sibling,
  // one for a half sibling. With no recorded parent there is nothing to share.
  async addSibling(input, identity, id) {
    const relative = query(this.db, PEOPLE).find(person => person.id === input.relativeTo);
    if (!relative) throw new Error('Choose someone in this tree.');
    const parents = query(this.db, EDGES).filter(edge => edge.child === relative.id);
    if (!parents.length) throw new Error(`Add a parent of ${relative.name} first. Siblings are linked through the parents they share.`);
    const chosen = parents.find(edge => edge.parent === input.sharedParent);
    const shared = input.siblingType === 'half' ? [chosen ?? parents.find(edge => edge.kind === 'biological') ?? parents[0]] : parents;
    const links = shared.map(edge => ({parent:edge.parent, kind:input.kind === 'adoptive' ? 'adoptive' : edge.kind}));
    query(this.db, `CREATE (person:Person {id:$id,name:$name,sex:$sex,generation:$generation,birthYear:$birthYear,deceased:$deceased,
        ageAtDeath:$ageAtDeath,ancestry:$ancestry,heightCm:$heightCm,weightKg:$weightKg})
      WITH person
      UNWIND $links AS link
      MATCH (parent:Person {id:link.parent})
      CREATE (parent)-[:PARENT_OF {kind:link.kind}]->(person)`,
      {...identity, id, generation:relative.generation ?? 0, links});
    return {...await this.refresh(), createdPersonId:id};
  }

  async linkPeople(input) {
    const state = this.getState();
    if (!state.people.some(person => person.id === input.personId)) throw new Error('Choose someone in this tree.');
    const {pattern} = prepareLink(state, input.personId, input);
    query(this.db, 'MATCH (person:Person {id:$id}), (relative:Person {id:$relativeTo}) CREATE ' + pattern,
      {id:input.personId, relativeTo:input.relativeTo, kind:input.kind ?? 'biological'});
    return this.refresh();
  }

  async updatePerson(input) {
    // Fields the form did not send keep their recorded values.
    const current = query(this.db, PEOPLE).find(person => person.id === input.id);
    const values = {...identityFields(input), ...profileFields({...current, ...Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined))})};
    if (!query(this.db, PEOPLE).some(p => p.id === input.id)) throw new Error('Choose someone in this tree.');
    query(this.db, `MATCH (p:Person {id:$id}) SET p.name=$name, p.sex=$sex, p.birthYear=$birthYear, p.deceased=$deceased,
      p.ageAtDeath=$ageAtDeath, p.ancestry=$ancestry, p.heightCm=$heightCm, p.weightKg=$weightKg`, {...values, id:input.id});
    return this.refresh();
  }

  async updateParentLink({parent, child, kind}) {
    if (!['biological','adoptive'].includes(kind)) throw new Error('Choose a biological or adoptive parent link.');
    const state = this.getState();
    const current = state.edges.find(e => e.parent === parent && e.child === child);
    if (!current) throw new Error('Choose a recorded parent link.');
    if (current.kind === kind) return this.refresh();
    prepareLink({...state, edges:state.edges.filter(e => e !== current)}, parent,
      {relativeTo:child, relation:'parent', kind});
    query(this.db, `MATCH (:Person {id:$parent})-[e:PARENT_OF]->(:Person {id:$child}) SET e.kind=$kind`,
      {parent,child,kind});
    return this.refresh();
  }

  // The index person's hereditary condition: FH, HBOC or Lynch syndrome. Changing
  // the condition withdraws notices that named the previous one.
  async setEvidence(status, conditionId) {
    if (!['unknown','confirmed'].includes(status)) throw new Error('Choose an available family history status.');
    const current = query(this.db, CASE_EVIDENCE, {subject:this.subject})[0];
    const target = conditionId ?? current?.conditionId ?? 'fh';
    if (!CASCADE_CONDITIONS.has(target)) throw new Error('Choose a hereditary condition with a family cascade rule.');
    const params = {subject:this.subject, target, confirmed:status === 'confirmed',
      source:status === 'confirmed' ? 'scenario-reported' : 'unrecorded'};
    if (current && current.conditionId === target) {
      query(this.db, `MATCH (:Person {id:$subject})-[e:HAS]->(:Condition {id:$target})
        SET e.confirmed = $confirmed, e.source = $source`, params);
      return this.refresh();
    }
    const active = this.getState().notices.filter(n => n.status === 'approved').map(n => n.recipientId);
    // Withdrawing the notices and replacing the index condition commit together (Relate 1.6).
    transaction(this.db, () => {
      this.setNoticeStatus(active, 'revoked');
      query(this.db, `MATCH (p:Person {id:$subject}), (next:Condition {id:$target})
        OPTIONAL MATCH (p)-[old:HAS]->(:Condition)<-[:TRIGGERED_BY]-(:Rule {tier:'cascade'})
        DELETE old
        WITH DISTINCT p, next
        CREATE (p)-[:HAS {confirmed:$confirmed, source:$source}]->(next)`, params);
    });
    return this.refresh();
  }

  async setBranches(ids) {
    if (ids !== null) {
      const neighbors = new Set();
      for (const edge of query(this.db, EDGES)) {
        if (edge.kind !== 'biological') continue;
        if (edge.parent === this.subject) neighbors.add(edge.child);
        if (edge.child === this.subject) neighbors.add(edge.parent);
      }
      if (!Array.isArray(ids) || ids.some(id => !neighbors.has(id))) {
        throw new Error('Choose biological branches connected to the index person.');
      }
    }
    query(this.db, "MATCH (c:DemoCase {id:'ramas-family'}) SET c.allowedBranches=$ids",
      {ids: ids === null ? null : [...new Set(ids)]});
    return this.refresh();
  }

  // Removes a relative and their recorded history. Notices to them are withdrawn first.
  async removePerson(id) {
    if (id === this.subject) throw new Error('The index person anchors this tree and cannot be removed.');
    const state = this.getState();
    if (!state.people.some(person => person.id === id)) throw new Error('Choose someone in this tree.');
    const active = state.notices.filter(n => n.recipientId === id && n.status === 'approved').map(n => n.recipientId);
    this.setNoticeStatus(active, 'revoked');
    await this.syncPending();
    // The person, their history and the branch selection change together (Relate 1.6).
    transaction(this.db, () => {
      query(this.db, `MATCH (p:Person {id:$id})
        OPTIONAL MATCH (p)-[:REPORTED_HISTORY]->(o:HealthObservation)
        DETACH DELETE o
        WITH DISTINCT p
        DETACH DELETE p`, {id});
      if (state.allowedBranches?.includes(id)) {
        query(this.db, "MATCH (c:DemoCase {id:'ramas-family'}) SET c.allowedBranches=$ids",
          {ids:state.allowedBranches.filter(branch => branch !== id)});
      }
    });
    return this.refresh();
  }

  async saveObservation(input) {
    const values = observationFields(input);
    if (!query(this.db, PEOPLE).some(p => p.id === input.personId)) throw new Error('Choose someone in this tree.');
    if (input.id != null) {
      const saved = query(this.db, OBSERVATIONS).find(item => item.id === input.id);
      if (!saved || saved.personId !== input.personId) throw new Error('This history entry does not belong to this person.');
      if (saved.privateRequest && values.visible) throw new Error('The relative asked to keep this entry out of visit summaries.');
      // The history entry keeps its identity; only its link to the catalog moves.
      query(this.db, `MATCH (o:HealthObservation {id:$id}), (c:Condition {id:$condition})
        SET o.condition=$condition, o.source=$source, o.onsetAge=$onsetAge, o.visible=$visible
        WITH o, c
        OPTIONAL MATCH (o)-[link:OF]->(:Condition)
        DELETE link
        WITH DISTINCT o, c
        CREATE (o)-[:OF]->(c)`,
        {...values, id:input.id});
    } else {
      query(this.db, `MATCH (p:Person {id:$personId}), (c:Condition {id:$condition})
        CREATE (p)-[:REPORTED_HISTORY]->(:HealthObservation
        {id:$id,condition:$condition,source:$source,onsetAge:$onsetAge,visible:$visible,privateRequest:$privateRequest})-[:OF]->(c)`,
        {...values, privateRequest:input.privateRequest === true && !values.visible, id:crypto.randomUUID(), personId:input.personId});
    }
    return this.refresh();
  }

  async removeObservation(id) {
    if (!query(this.db, OBSERVATIONS).some(o => o.id === id)) throw new Error('This history entry is unavailable.');
    query(this.db, 'MATCH (o:HealthObservation {id:$id}) DETACH DELETE o', {id});
    return this.refresh();
  }

  async hideReviewedObservation({id, personId}) {
    // The response refers to this entry even if its medical details were edited meanwhile.
    query(this.db, `MATCH (:Person {id:$personId})-[:REPORTED_HISTORY]->(o:HealthObservation {id:$id})
      SET o.privateRequest=true, o.visible=false`, {id, personId});
    return this.refresh();
  }

  migrateLegacyCopy() {
    // Only the app-owned labels and notice copy changed. Keep the OPFS names,
    // relationship edits, permissions, notice IDs and clinical provenance.
    // Advance the marker last so interruption between statements is recoverable.
    query(this.db, "MATCH (c:Condition {id:'fh'}) SET c.label = $label", {label:CONDITION_LABEL});
    query(this.db, "MATCH (g:Guideline {id:'fh-contact-v1'}) SET g.title = $title", {title:GUIDELINE_TITLE});
    query(this.db, `MATCH (:Person {id:$subject})-[n:NOTICE]->(:Person)
      WHERE n.status = 'approved' SET n.synced = false`, {subject:this.subject});
    // Version 2 only changed this copy; ensureClinicalLayers completes the upgrade.
    query(this.db, "MATCH (c:DemoCase {id:'ramas-family'}) SET c.version = 2");
  }

  getState() {
    const params = {subject:this.subject};
    const people = read(this.db, PEOPLE);
    const edges = read(this.db, EDGES);
    const paths = read(this.db, KINSHIP_PATHS, params);
    const evidence = read(this.db, CASE_EVIDENCE, params)[0];
    const input = {subject:this.subject, people, edges, paths};
    const kinship = evaluateKinship(input);
    const allowedBranches = read(this.db, "MATCH (c:DemoCase {id:'ramas-family'}) RETURN c.allowedBranches AS branches")[0]?.branches ?? null;
    let scoped = kinship;
    if (allowedBranches !== null) {
      const allowed = new Set(allowedBranches);
      // The upward query leg is stored ancestor-first, ending at the index.
      const eligiblePaths = paths.filter(row => allowed.has(row.up.length > 1 ? row.up.at(-2) : row.down[1]));
      scoped = evaluateKinship({...input, paths:eligiblePaths});
    }
    const candidates = evidence?.confirmed ? scoped.candidates : [];
    const includedIds = new Set(scoped.candidates.map(person => person.id));
    const excluded = [...kinship.excluded];
    for (const candidate of kinship.candidates) {
      if (!includedIds.has(candidate.id)) excluded.push({...candidate, code:'restricted_branch',
        reason:'This person is outside the branches selected for family outreach.'});
    }
    if (!evidence?.confirmed) {
      for (const {id, name, path, paths:routes} of scoped.candidates) {
        excluded.push({id, name, path, paths:routes, code:'case_unconfirmed',
          reason:'The index person’s condition has not been confirmed in this case. No educational notice is suggested.'});
      }
    }
    return {
      workspace:this.workspace, profile:this.subject, people, edges, relationships:kinship.candidates, allowedBranches,
      observations:read(this.db, OBSERVATIONS), partners:read(this.db, PARTNERS), candidates, excluded,
      notices:read(this.db, NOTICES, params), noticePreview:noticeOptions(evidence)[0].notice,
      noticeOptions:noticeOptions(evidence), persistence:this.persistence,
      cascadeConditions:[...CASCADE_CONDITIONS.values()].map(rule => ({id:rule.triggeredBy, rule:rule.id, label:conditionLabel(rule.triggeredBy)})),
      filiation:edges.find(edge => edge.parent === 'tomas' && edge.child === 'ana')?.kind,
      guideline:evidence ? {title:evidence.title, url:evidence.url} : null, evidence:evidence ?? null,
      ...(this.workspace === 'published' ? {publication:read(this.db, PUBLICATION_QUERY)[0]?.publication ?? null,
        pedigree:read(this.db, PEDIGREE_PEOPLE)} : {}),
    };
  }

  async refresh() {
    const state = this.getState();
    const eligible = new Set(state.candidates.map(candidate => candidate.id));
    const invalid = state.notices.filter(n => n.status === 'approved' && !eligible.has(n.recipientId));
    if (!invalid.length && state.notices.every(n => n.synced)) return state;
    this.setNoticeStatus(invalid.map(n => n.recipientId), 'revoked');
    // Re-read pending events after invalidating any newly ineligible recipient.
    await this.syncPending();
    return {...state, notices:query(this.db, NOTICES, {subject:this.subject})};
  }

  async toggleFiliation() {
    if (this.workspace !== 'demo') throw new Error('The example parent link belongs to Rosa’s tree.');
    query(this.db, TOGGLE_FILIATION);
    return this.refresh();
  }

  // A what-if without saving (Relate 1.6): switch Tomás and Ana's link inside an explicit
  // transaction, read Rosa's notice scope and Ana's signals, then roll back.
  previewFiliation() {
    if (this.workspace !== 'demo') throw new Error('The example parent link belongs to Rosa’s tree.');
    if (typeof this.db.begin !== 'function') throw new Error('This Relate build cannot preview a change without saving it.');
    const look = () => {
      const state = this.getState();
      return {kind:state.filiation, eligible:state.candidates.some(person => person.id === 'ana'),
        signals:this.getSignals('ana').signals.filter(item => item.verdict === 'signal').map(item => ({id:item.id, label:item.label}))};
    };
    const before = look();
    let after;
    this.db.begin();
    try {
      query(this.db, TOGGLE_FILIATION);
      after = look();
    } finally {
      this.db.rollback();
    }
    const now = look();
    return {before, after, rolledBack:now.kind === before.kind && now.signals.length === before.signals.length,
      lost:before.signals.filter(item => !after.signals.some(next => next.id === item.id)),
      gained:after.signals.filter(item => !before.signals.some(prev => prev.id === item.id))};
  }

  setNoticeStatus(ids, status, notice = null) {
    if (!ids.length) return;
    // A single Cypher statement commits all recipients as one selection.
    query(this.db, `
      MATCH (s:Person {id:$subject}), (r:Person)
      WHERE r.id IN $ids
      MERGE (s)-[n:NOTICE]->(r)
      SET n.status=$status, n.synced=false, n.message=$message, n.source=$source`,
      {subject:this.subject, ids, status, message:notice?.message ?? null, source:notice?.source ?? null});
  }

  async approve(ids, wording = 'condition') {
    if (!Array.isArray(ids)) throw new Error('Select the relatives who may receive the notice.');
    const state = this.getState();
    const choice = noticeOptions(state.evidence).find(option => option.value === wording);
    if (!choice) throw new Error('Choose one of the available notice texts.');
    const eligible = new Set(state.candidates.map(person => person.id));
    if (ids.some(id => !eligible.has(id))) throw new Error('The selection includes an ineligible recipient.');
    const approved = new Set(state.notices.filter(n => n.status === 'approved').map(n => n.recipientId));
    this.setNoticeStatus([...new Set(ids)].filter(id => !approved.has(id)), 'approved', choice.notice);
    return this.refresh();
  }

  async revoke(ids) {
    if (!Array.isArray(ids)) throw new Error('Select the notices to revoke.');
    const active = this.getState().notices.filter(n => n.status === 'approved' && ids.includes(n.recipientId));
    this.setNoticeStatus(active.map(n => n.recipientId), 'revoked');
    return this.refresh();
  }

  async syncPending() {
    const pending = query(this.db, NOTICE_CONTENT, {subject:this.subject}).filter(n => !n.synced);
    for (const authorization of pending) {
      const {recipientId} = authorization;
      const inbox = await this.openInbox(recipientId);
      try {
        const muted = query(inbox, INBOX_SETTINGS)[0]?.muted === true;
        writeInbox(inbox, muted ? null : authorization);
      } finally { inbox.free(); }
      query(this.db, `
        MATCH (:Person {id:$subject})-[n:NOTICE]->(:Person {id:$recipientId})
        SET n.synced = true`, {subject:this.subject, recipientId});
    }
  }

  async withRecipientInbox(id, action) {
    const state = await this.refresh();
    if (!state.people.some(p => p.id === id && id !== this.subject)) throw new Error('This recipient profile is unavailable.');
    const inbox = await this.openInbox(id);
    try {
      return action(inbox);
    } finally { inbox.free(); }
  }

  async getInboxView(id) {
    return this.withRecipientInbox(id, inbox => {
      const muted = query(inbox, INBOX_SETTINGS)[0]?.muted === true;
      if (muted) writeInbox(inbox, null);
      return {muted, notices:muted ? [] : query(inbox, MAIL)};
    });
  }

  async getInbox(id) {
    return (await this.getInboxView(id)).notices;
  }

  async setInboxMuted(id, muted) {
    if (typeof muted !== 'boolean') throw new Error('Choose whether to mute this inbox.');
    return this.withRecipientInbox(id, inbox => {
      const setting = "MERGE (s:InboxSettings {id:'education'}) SET s.muted=$muted";
      if (muted) {
        query(inbox, setting, {muted:true});
        writeInbox(inbox, null);
      } else {
        const authorization = query(this.db, NOTICE_CONTENT, {subject:this.subject}).find(n => n.recipientId === id);
        // Make a still-authorized message available before acknowledging unmute.
        writeInbox(inbox, authorization);
        query(inbox, setting, {muted:false});
      }
      return {muted, notices:muted ? [] : query(inbox, MAIL)};
    });
  }

  async reset() {
    if (this.workspace !== 'demo' && this.workspace !== 'published') throw new Error('Only the example trees can be reset.');
    const notices = query(this.db, NOTICES, {subject:this.subject});
    this.setNoticeStatus(notices.map(n => n.recipientId), 'revoked');
    await this.syncPending();
    this.db.reset();
    return this.init();
  }
}
