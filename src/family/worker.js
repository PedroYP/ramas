import {FamilyWorkspaces} from './workspaces.js';

let workspaces;
let queue = Promise.resolve();
const stateActions = new Set([
  'refresh', 'addPerson', 'linkPeople', 'updatePerson', 'updateParentLink', 'setEvidence', 'toggleFiliation', 'setBranches',
  'approve', 'revoke', 'saveObservation', 'removeObservation', 'hideReviewedObservation', 'reset', 'removePerson'
]);
const isStorageLocked = error => /storage locked|lock already held/i.test(String(error?.message ?? error));

// Relate 1.6: a statement that runs longer than this ends with a TimedOut envelope and the
// store stays usable, so a runaway query cannot freeze the family worker.
const STATEMENT_TIMEOUT_MS = 15000;
function bounded(db) {
  db.setStatementTimeout?.(STATEMENT_TIMEOUT_MS);
  return db;
}

async function openPersistent(engine, name) {
  // Chrome can briefly retain exclusive OPFS handles after the preceding tab closes.
  for (const delay of [0, 50, 150, 300, 500]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try { return bounded(await engine.RelateDb.open('opfs://' + name)); }
    catch (error) { if (!isStorageLocked(error) || delay === 500) throw error; }
  }
}

function workspacePreferences(directory) {
  const filename = 'ramas-workspace-v1.json';
  let temporary;
  return {
    async read() {
      if (!directory) return temporary;
      try {
        const file = await (await directory.getFileHandle(filename)).getFile();
        return JSON.parse(await file.text());
      } catch (error) {
        if (error.name === 'NotFoundError') return null;
        throw error;
      }
    },
    async write(value) {
      if (!directory) { temporary = value; return; }
      const file = await directory.getFileHandle(filename, {create:true});
      const writer = await file.createWritable();
      try {
        await writer.write(JSON.stringify(value));
        await writer.close();
      } catch (error) {
        await writer.abort().catch(() => {});
        throw error;
      }
    }
  };
}

async function initialize(assetUrl) {
  if (workspaces) return workspaces.init();
  const engine = await import(/* @vite-ignore */ assetUrl);
  await engine.default();
  const durable = typeof navigator.storage?.getDirectory === 'function'
    && typeof self.FileSystemFileHandle?.prototype.createSyncAccessHandle === 'function';
  const directory = durable ? await navigator.storage.getDirectory() : null;
  const temporaryStores = new Map();
  async function openStore(name) {
    // Keep the demo's original OPFS names, including each recipient's inbox.
    if (durable) return openPersistent(engine, name);
    if (!temporaryStores.has(name)) temporaryStores.set(name, bounded(new engine.RelateDb()));
    const db = temporaryStores.get(name);
    // The shared in-memory store stays open; the wrapper keeps Relate 1.6's transaction methods.
    return {execute:db.execute.bind(db), reset:db.reset.bind(db), begin:db.begin.bind(db), commit:db.commit.bind(db),
      rollback:db.rollback.bind(db), classify:db.classify.bind(db), free() {}};
  }
  workspaces = new FamilyWorkspaces(openStore, workspacePreferences(directory), durable ? 'opfs' : 'memory');
  return workspaces.init();
}

async function processRequest({method, args}) {
  if (method === 'init') return initialize(args[0]);
  if (!workspaces?.repo) throw new Error('Open a family tree first.');
  if (method === 'openTree') return workspaces.switchTo(args[0]);
  if (method === 'createTree') return workspaces.createTree(args[0]);
  if (method === 'createTreeFromPedigree') return workspaces.createTreeFromPedigree(args[0], args[1]);
  if (method === 'renameTree') return workspaces.renameTree(args[0], args[1]);
  const action = method === 'getState' ? 'refresh' : method;
  if (stateActions.has(action)) return workspaces.state(await workspaces.repo[action](...args));
  if (['getInbox','getInboxView','setInboxMuted','getRelationships','getKinship','getCare','inspectTraversal','previewFiliation',
    'getSignals','getLayers','searchConditions'].includes(action)) {
    return workspaces.repo[action](...args);
  }
  throw new Error('Unknown family action.');
}

self.onmessage = ({data}) => {
  queue = queue.then(async () => {
    try { self.postMessage({id:data.id, value:await processRequest(data)}); }
    catch (error) {
      const detail = String(error?.message ?? error);
      const message = isStorageLocked(error)
        ? 'The family case is open in another tab. Close it, then try again.'
        : detail;
      self.postMessage({id:data.id, error:message});
    }
  });
};
