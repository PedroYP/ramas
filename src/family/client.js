export function createFamilyClient() {
  const worker = new Worker(new URL('./worker.js', import.meta.url), {type:'module'});
  const pending = new Map();
  let nextId = 0;
  let closed = false;

  worker.onmessage = ({data}) => {
    const call = pending.get(data.id);
    if (!call) return;
    pending.delete(data.id);
    if (data.error) call.reject(new Error(data.error));
    else call.resolve(data.value);
  };
  function shutdown(reason) {
    closed = true;
    worker.terminate();
    for (const call of pending.values()) call.reject(new Error(reason));
    pending.clear();
  }
  worker.onerror = event => shutdown(event.message || 'The family graph could not start.');
  worker.onmessageerror = () => shutdown('The browser could not read the family graph response.');

  function request(method, ...args) {
    if (closed) return Promise.reject(new Error('The family session is closed.'));
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, {resolve, reject});
      worker.postMessage({id, method, args});
    });
  }

  return {
    init: () => request('init', new URL(`${import.meta.env.BASE_URL}relate/relate.js`, document.baseURI).href),
    getState: () => request('getState'),
    createTree: owner => request('createTree', owner),
    createTreeFromPedigree: (pedigree, details) => request('createTreeFromPedigree', pedigree, details),
    openTree: workspace => request('openTree', workspace),
    renameTree: (id, input) => request('renameTree', id, input),
    addPerson: input => request('addPerson', input),
    linkPeople: input => request('linkPeople', input),
    updatePerson: input => request('updatePerson', input),
    updateParentLink: input => request('updateParentLink', input),
    setEvidence: (status, condition) => request('setEvidence', status, condition),
    setBranches: ids => request('setBranches', ids),
    saveObservation: input => request('saveObservation', input),
    removeObservation: id => request('removeObservation', id),
    removePerson: id => request('removePerson', id),
    hideReviewedObservation: entry => request('hideReviewedObservation', entry),
    getRelationships: subject => request('getRelationships', subject),
    getKinship: subject => request('getKinship', subject),
    getCare: subject => request('getCare', subject),
    inspectTraversal: mode => request('inspectTraversal', mode),
    getSignals: subject => request('getSignals', subject),
    getLayers: () => request('getLayers'),
    searchConditions: text => request('searchConditions', text),
    toggleFiliation: () => request('toggleFiliation'),
    previewFiliation: () => request('previewFiliation'),
    approve: (ids, wording) => request('approve', ids, wording),
    revoke: ids => request('revoke', ids),
    getInbox: id => request('getInbox', id),
    getInboxView: id => request('getInboxView', id),
    setInboxMuted: (id, muted) => request('setInboxMuted', id, muted),
    reset: () => request('reset'),
    close: () => shutdown('The family session is closed.'),
  };
}
