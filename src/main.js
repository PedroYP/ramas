import './typography.css';
import './care/care.css';
import './care/visit.js';
import './care/sharing.js';
import { showRecipient } from './care/recipient.js';
import { createFamilyClient } from './family/client.js';
import { createTerritoryClient } from './territory.js';
import { createHouseholdClient } from './household.js';
import { mountApp } from './ui/app.js';

const recipientView = location.hash.startsWith('#access/');
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('#main')?.focus();
});
if (recipientView) {
  void showRecipient();
} else {
  const family = createFamilyClient();
  mountApp({ family, territory:createTerritoryClient(), household:createHouseholdClient() });
  // A discarded or back-cached document must release the worker's exclusive OPFS handles.
  window.addEventListener('pagehide', () => family.close(), {once:true});
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}
window.addEventListener('hashchange', event => {
  if (recipientView || new URL(event.newURL).hash.startsWith('#access/')) location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js');
      await navigator.serviceWorker.ready;
      window.dispatchEvent(new Event('ramas:offline-ready'));
    } catch {
      window.dispatchEvent(new Event('ramas:offline-unavailable'));
    }
  });
}
