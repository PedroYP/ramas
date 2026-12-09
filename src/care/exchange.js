const prefix = 'ramas.handoff.owner.v1.';
const encode = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
const decode = text => Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')), c => c.charCodeAt(0));
const randomKey = () => encode(crypto.getRandomValues(new Uint8Array(24)));
const now = () => Math.floor(Date.now() / 1000);

async function encrypt(value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, new TextEncoder().encode(JSON.stringify(value)));
  return encode(new Uint8Array([...iv, ...new Uint8Array(data)]));
}
async function decrypt(text, secret) {
  const bytes = decode(text);
  const key = await crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)}, key, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

let localStore;
function connect() {
  if (!localStore) localStore = new Promise((resolve,reject) => {
    const request = indexedDB.open('ramas-device-handoffs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('links', {keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { localStore = undefined; reject(request.error); };
  });
  return localStore;
}
// Read, check expiry and consume an invitation inside the same browser transaction.
async function localChange(id, action) {
  const db = await connect();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('links','readwrite');
    const store = tx.objectStore('links');
    const request = store.get(id);
    let result, failure;
    request.onsuccess = () => {
      try {
        let row = request.result;
        if (row && row.expires <= now()) { store.delete(id); row = undefined; }
        result = action(row,store);
      } catch (error) { failure = error; }
    };
    tx.oncomplete = () => failure ? reject(failure) : resolve(result);
    tx.onabort = () => reject(tx.error || new Error('The local handoff could not be saved.'));
  });
}
function check(row, role, token) {
  if (!row || row[role] !== token) throw new Error('This link is unavailable, expired, or belongs to another browser.');
}
async function remote(path, method, token, body) {
  const headers = {'Accept':'application/json'};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch('/exchange' + path, {
    method, headers, body:body && JSON.stringify(body), cache:'no-store', credentials:'omit',
    referrerPolicy:'no-referrer', signal: AbortSignal.timeout(8000)
  });
  if (res.status === 204) return;
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('The connected handoff service is unavailable. Start the full app or use a device-only link.');
  const data = await res.json();
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'The handoff could not be completed.');
  return data;
}
function remember(item) { localStorage.setItem(prefix + item.id, JSON.stringify(item)); }
function reviewedEntry(item) {
  return item.kind === 'invitation' && item.meta?.observation?.id;
}
function retire(item) {
  if (!reviewedEntry(item) || item.privacyDecision === 'cleared') {
    localStorage.removeItem(prefix + item.id);
    return null;
  }
  // The key, tokens and medical snapshot expire. Keep the unresolved permission.
  const closed = {id:item.id, workspace:item.workspace, kind:item.kind, closed:true,
    meta:{personId:item.meta.personId, observation:{id:item.meta.observation.id}},
    privacyDecision:item.privacyDecision};
  remember(closed);
  return closed;
}
function ownerLinks(workspace, kind, includeClosed) {
  const links = [];
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(prefix)) continue;
    let item = JSON.parse(localStorage.getItem(k));
    if (!item || item.workspace !== workspace || item.kind !== kind) continue;
    if (!item.closed && item.expires <= now()) item = retire(item);
    if (item && (includeClosed || !item.closed)) links.push(item);
  }
  return links.sort((a,b) => b.created-a.created);
}
export function listLinks(workspace, kind) {
  return ownerLinks(workspace, kind, false);
}
export function privacyInvitations(workspace) {
  return ownerLinks(workspace, 'invitation', true).filter(item => reviewedEntry(item) && item.privacyDecision !== 'cleared');
}
export function confirmClosedInvitations(workspace, observationId, reviewedIds) {
  for (const item of privacyInvitations(workspace)) {
    if (item.closed && !item.privacyDecision && reviewedEntry(item) === observationId && reviewedIds.includes(item.id)) {
      localStorage.removeItem(prefix + item.id);
    }
  }
}
export function accessUrl(item) {
  const address = new URL(location.pathname, location.origin);
  address.hash = ['access',item.mode,item.id,item.reader,item.secret].join('/');
  return address.href;
}
export function parseAccess(hash) {
  const parts = hash.replace(/^#/,'').split('/');
  if (parts[0] !== 'access' || parts.length !== 5 || !['device','connected'].includes(parts[1]) ||
      !parts.slice(2).every(part => /^[A-Za-z0-9_-]{32,44}$/.test(part))) throw new Error('This handoff link is incomplete.');
  return {mode:parts[1],id:parts[2],reader:parts[3],secret:parts[4]};
}
export async function connectedLinksAvailable() {
  try {
    const capabilities = await remote('', 'GET');
    return capabilities?.connectedLinks === true;
  } catch {
    return false;
  }
}
export async function issue({kind,workspace,mode,hours,payload,label,meta = {}}) {
  if (mode !== 'device' && mode !== 'connected') throw new Error('Choose where this link will open.');
  const secret = encode(crypto.getRandomValues(new Uint8Array(32)));
  const ciphertext = await encrypt(payload,secret);
  const allowResponse = kind === 'invitation' || payload.reviewRequested === true;
  const data = {kind,hours,ciphertext,synthetic:true,allowResponse};
  let keys;
  if (mode === 'connected') keys = await remote('','POST',null,data);
  else {
    keys = {id:randomKey(),reader:randomKey(),manager:randomKey(),expires:now()+hours*3600};
    await localChange(keys.id,(_,store) => store.add({...keys,kind,ciphertext,allowResponse,decision:null}));
  }
  const item = {...keys,kind,workspace,secret,mode,label,meta,allowResponse,created:Date.now()};
  try { remember(item); } catch {
    await revoke(item);
    throw new Error('Owner controls could not be saved. The handoff was canceled.');
  }
  return item;
}
export async function readLink(link) {
  const row = link.mode === 'connected' ? await remote('/'+link.id,'GET',link.reader) :
    await localChange(link.id, row => {
      check(row,'reader',link.reader);
      if (row.kind === 'invitation' && row.decision) throw new Error('This invitation has already been answered.');
      return row;
    });
  return {kind:row.kind,expires:row.expires,decision:row.decision,payload:await decrypt(row.ciphertext,link.secret)};
}
export async function answerLink(link,decision,payload) {
  const ciphertext = await encrypt(payload,link.secret);
  if (link.mode === 'connected') return remote('/'+link.id+'/response','PUT',link.reader,{decision,ciphertext});
  return localChange(link.id,(row,store) => {
    check(row,'reader',link.reader);
    if (row.kind === 'visit' && !row.allowResponse) throw new Error('This brief was shared for reading only.');
    if (row.kind === 'notice' || row.decision) throw new Error('This link cannot accept another response.');
    store.put({...row,decision,reply:ciphertext});
  });
}
export async function readReply(item) {
  const row = item.mode === 'connected' ? await remote('/'+item.id+'/status','GET',item.manager) :
    await localChange(item.id,row => {check(row,'manager',item.manager); return row;});
  const reply = row.reply ? await decrypt(row.reply,item.secret) : null;
  if (reviewedEntry(item) && (row.decision === 'declined' ||
      (row.decision === 'accepted' && typeof reply?.visible === 'boolean'))) {
    const saved = JSON.parse(localStorage.getItem(prefix + item.id));
    if (saved) {
      saved.privacyDecision = row.decision === 'accepted' && !reply.visible ? 'private' : 'cleared';
      if (saved.closed) retire(saved);
      else remember(saved);
    }
  }
  return {decision:row.decision,reply};
}
export async function revoke(item) {
  if (item.mode === 'connected') await remote('/'+item.id,'DELETE',item.manager);
  else await localChange(item.id,(row,store) => { if (row) { check(row,'manager',item.manager); store.delete(item.id); } });
  const saved = JSON.parse(localStorage.getItem(prefix + item.id));
  if (saved) retire(saved);
}
export function downloadText(title,text) {
  const url = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href=url; link.download=title; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
