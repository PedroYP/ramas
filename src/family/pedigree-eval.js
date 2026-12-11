import {FamilyRepository} from './repository.js';
import {PEDIGREE_FORMAT, SYNDROME_RULES, normalizePedigree} from './pedigree.js';

// What Ramas finds in a family, compared with what the published report found.
// createDb returns an empty Relate store (WASM in memory). Nothing is persisted.
//  - before: the family as the clinicians first saw it, without diagnoses made after the
//    genetic test. Does a published family-history rule suggest a conversation?
//  - after: the proband's syndrome confirmed. Who is on the notice list (first and second
//    degree), and who does a second round reach, started from each relative confirmed as a
//    carrier, as clinical cascade testing does?
const brief = signal => ({rule:signal.id, label:signal.label, verdict:signal.verdict, headline:signal.headline,
  missing:signal.missing ?? [], summary:signal.summary ?? null});

export function canonical(input) {
  return input?.format === PEDIGREE_FORMAT && input.proband === 'index' && Array.isArray(input.unrecorded) ? input : normalizePedigree(input);
}

export async function openPedigree(input, {createDb, stage = 'after'} = {}) {
  const p = canonical(input);
  const repo = new FamilyRepository(createDb(), async () => createDb(), 'memory', 'published', p, {stage});
  await repo.init();
  return repo;
}

export async function evaluatePedigree(input, {createDb, year} = {}) {
  const p = canonical(input);
  const asOf = year ?? p.asOfYear ?? new Date().getFullYear();
  const rules = SYNDROME_RULES[p.paper.syndrome];
  const started = performance.now();
  const before = await openPedigree(p, {createDb, stage:'before'});
  const after = await openPedigree(p, {createDb, stage:'after'});
  try {
    const checks = (repo, id) => repo.getSignals(id, {year:asOf});
    const probandRun = checks(before, 'index');
    const relevant = signals => signals.filter(item => rules.includes(item.id)).map(brief);
    const proband = relevant(probandRun.signals);
    const state = after.getState();
    const notice = new Map(state.candidates.map(item => [item.id, item]));
    const excluded = new Map(state.excluded.map(item => [item.id, item]));
    const person = id => p.people.find(item => item.id === id);
    const confirmed = p.paper.carriers.filter(id => id !== 'index' && person(id)?.test === 'carrier');
    const secondWave = new Map();
    for (const from of confirmed) {
      for (const relative of after.getKinship(from).candidates) {
        if (relative.id !== 'index' && !notice.has(relative.id) && !secondWave.has(relative.id)) {
          secondWave.set(relative.id, {from, fromLabel:person(from).label, relationship:relative.relationship, degree:relative.degree});
        }
      }
    }
    const describe = id => {
      const own = relevant(checks(before, id).signals);
      const out = excluded.get(id);
      return {
        id, label:person(id).label, role:person(id).role, test:person(id).test, deceased:person(id).deceased,
        signal:own.some(item => item.verdict === 'signal'), checks:own.map(({rule, verdict}) => ({rule, verdict})),
        notice:notice.has(id) ? {relationship:notice.get(id).relationship, degree:notice.get(id).degree} : null,
        excluded:out ? {code:out.code, reason:out.reason} : null,
        secondWave:secondWave.get(id) ?? null,
        diagnosedAfterTest:p.history.some(item => item.person === id && item.afterTesting),
      };
    };
    const carriers = p.paper.carriers.filter(id => id !== 'index').map(describe);
    const nonCarriers = p.paper.nonCarriers.map(describe);
    const criterionRule = /amsterdam/i.test(p.paper.criterion ?? '') ? 'lynch-amsterdam-ii' : null;
    const count = (list, test) => list.filter(test).length;
    return {
      id:p.id, title:p.title, country:p.country, syndrome:p.paper.syndrome, gene:p.paper.gene, asOfYear:asOf,
      source:p.source, people:p.people.length, recordedEntries:p.history.length, unrecorded:p.unrecorded.length,
      proband:{label:p.probandLabel, checks:proband, patternFound:proband.some(item => item.verdict === 'signal'),
        allChecks:probandRun.signals.map(brief), queryMs:Math.round(probandRun.elapsedMs * 10) / 10},
      cypher:probandRun.query,
      paperCriterion:p.paper.criterion,
      criterionCheck:criterionRule ? proband.find(item => item.rule === criterionRule) ?? null : null,
      noticeList:state.candidates.map(item => ({id:item.id, label:person(item.id)?.label, relationship:item.relationship, degree:item.degree})),
      carriers, nonCarriers,
      metrics:{
        carriers:carriers.length,
        carriersWithSignal:count(carriers, item => item.signal),
        carriersOnNoticeList:count(carriers, item => item.notice),
        carriersReachedBySecondWave:count(carriers, item => !item.notice && item.secondWave),
        carriersNotReached:count(carriers, item => !item.notice && !item.secondWave),
        nonCarriers:nonCarriers.length,
        nonCarriersWithSignal:count(nonCarriers, item => item.signal),
      },
      totalMs:Math.round(performance.now() - started),
    };
  } finally {
    before.db.free?.();
    after.db.free?.();
  }
}
