// Checks every external source the app links to: guideline citations and the
// plain-language pages for each condition. Some public health sites refuse
// automated requests with 403 while serving browsers normally; those are reported
// as "browser only" rather than as failures. Any 404 or server error fails.
import { CONDITION_CATALOG, GUIDELINES } from '../src/family/catalog.js';
import { CARE_SOURCES } from '../src/family/care-catalog.js';
import { CDC_HISTORY } from '../src/care/summary.js';

const BROWSER_ONLY = [/(^|\.)cdc\.gov$/, /(^|\.)ahajournals\.org$/, /(^|\.)onlinelibrary\.wiley\.com$/, /(^|\.)stroke\.org$/];
const sources = new Map();
for (const item of GUIDELINES) sources.set(item.url, item.title);
for (const item of CARE_SOURCES) sources.set(item.url, item.title);
for (const item of CONDITION_CATALOG) if (item.plainUrl) sources.set(item.plainUrl, item.label + ' (plain-language page)');
sources.set(CDC_HISTORY, 'CDC family health history');

let failed = 0;
for (const [url, label] of sources) {
  let status;
  try {
    const response = await fetch(url, {
      redirect: 'follow', signal: AbortSignal.timeout(20000),
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36' },
    });
    status = response.status;
  } catch (error) {
    status = 'error: ' + error.message;
  }
  const host = new URL(url).hostname;
  const browserOnly = status === 403 && BROWSER_ONLY.some(pattern => pattern.test(host));
  const ok = (typeof status === 'number' && status < 400) || browserOnly;
  if (!ok) failed += 1;
  console.log(`${ok ? (browserOnly ? 'browser only' : 'ok') : 'FAIL'}\t${status}\t${url}\t${label}`);
}
if (failed) {
  console.error(`${failed} source link(s) failed.`);
  process.exit(1);
}
console.log(`All ${sources.size} source links respond.`);
