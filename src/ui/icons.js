const paths = {
  family: '<circle cx="12" cy="5" r="2.4"/><circle cx="5" cy="18" r="2.4"/><circle cx="19" cy="18" r="2.4"/><path d="M12 8v4M5 15v-3h14v3"/>',
  map: '<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2ZM9 3v15m6-12v15"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  leaf: '<path d="M5 19c1-5 6-9 12-12M6 16S.5 4 20 3c0 13-6 17-14 13Z"/>',
  layers: '<path d="m3 7 9-4 9 4-9 4Zm0 5 9 4 9-4m-18 5 9 4 9-4"/>',
  route: '<circle cx="5" cy="17" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M5 14v-3a3 3 0 0 1 3-3h3m7 1v4a3 3 0 0 1-3 3h-3"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  shield: '<path d="M12 3 4 6v5c0 5 3 8 8 11 5-3 8-6 8-11V6ZM8.5 12l2 2 5-5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  swap: '<path d="M3 7h15l-3-3m6 13H6l3 3m9-13-3 3M6 17l3-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  user: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m-1-15a3 3 0 0 1 0 6m3 3a6 6 0 0 1 4 6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  book: '<path d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v14c-4-1-6 0-9 2-3-2-5-3-9-2ZM12 6v14"/>',
  refresh: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  flask: '<path d="M9 3h6m-5 0v6l-6 10a1.4 1.4 0 0 0 1.2 2h13.6a1.4 1.4 0 0 0 1.2-2L14 9V3M7 15h10"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
  external: '<path d="M13 4h7v7m-1-6-9 9m-1-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"/>',
  offline: '<path d="m3 3 18 18M2 9a16 16 0 0 1 4-2m4-1a16 16 0 0 1 12 3m-17 3a12 12 0 0 1 5-2m6 1a12 12 0 0 1 3 1m-11 3a7 7 0 0 1 7-.3"/><circle cx="12" cy="18" r="1"/>',
  edit: '<path d="m4 16 10-10 4 4L8 20l-5 1Zm10-10 2-2a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3l-2 2"/>',
  home: '<path d="m3 11 9-8 9 8m-16-2v11h14V9m-9 11v-6h4v6"/>',
  bars: '<path d="M4 20V9h4v11m3 0V4h4v16m3 0v-7h4v7"/>',
};

export function icon(name, size = 18) {
  return '<svg aria-hidden="true" class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name] || '')+'</svg>';
}

export function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
}

export const mark = '<svg class="brand-mark" width="38" height="38" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-linecap="round" stroke-width="2.7"><path d="M9 39V22A12 12 0 0 1 21 10h5M9 35 31 13M9 35h12a13 13 0 0 0 13-13"/></g><g fill="currentColor"><circle cx="9" cy="39" r="3"/><circle cx="26" cy="10" r="3"/><circle cx="32" cy="12" r="3"/><circle cx="34" cy="22" r="3"/></g></svg>';
