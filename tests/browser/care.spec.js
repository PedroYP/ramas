import { expect, test } from '@playwright/test';
import { openSection } from './helpers.js';
import { readFile } from 'node:fs/promises';

test.use({trace:'off'});

async function startTree(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Create a family tree'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name=name]').fill('Morgan');
  await dialog.getByRole('button',{name:'Create tree'}).click();
  await page.locator('.stage-add').click();
  await dialog.locator('[name=name]').fill('Avery');
  await dialog.locator('[name=sex]').selectOption('f');
  await dialog.locator('[name=relation]').selectOption('parent');
  await dialog.getByRole('button',{name:'Add relative'}).click();
  await expect(dialog).not.toBeVisible();
}

// The visit opens the same condition dialog as the family screen.
async function addHistory(page, {person, condition, search, age}) {
  const history = page.locator('ramas-visit [data-history]');
  if (await history.getAttribute('open') === null) await page.getByText('Record or correct family history',{exact:true}).click();
  await page.getByRole('button',{name:'Add a history entry'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name=personId]').selectOption({label:person});
  if (search) {
    await dialog.getByRole('searchbox').fill(search);
    await expect(dialog.locator('.condition-chip.best')).toHaveAttribute('data-condition-chip', condition);
    await dialog.getByRole('searchbox').press('Enter');
  } else await dialog.locator(`[data-condition-chip="${condition}"]`).click();
  if (age !== undefined) await dialog.locator('[name=onsetAge]').fill(String(age));
  await dialog.getByRole('button',{name:'Save condition'}).click();
  await expect(dialog).not.toBeVisible();
}

async function inviteForExistingEntry(page, mode) {
  await startTree(page);
  await openSection(page, 'visit');
  await addHistory(page, {person:'Avery', condition:'stroke'});
  await page.getByLabel('Avery · Stroke').waitFor();
  await addHistory(page, {person:'Morgan', condition:'heart-disease'});
  await page.getByLabel('Morgan · Heart disease').waitFor();
  await openSection(page, 'family');
  await page.getByText('Ask a relative to check their entry',{exact:true}).click();
  await page.getByLabel('Entry to review').selectOption({label:'Stroke'});
  await page.getByLabel('Where will it open?').selectOption(mode);
  await page.getByRole('button',{name:'Create invitation'}).click();
  return page.getByRole('link',{name:'Open recipient view'}).getAttribute('href');
}

test('unverified history stays out of the preview, print, download and local link until reconnection', async ({page,context,browser})=>{
  const url = await inviteForExistingEntry(page,'connected');
  await openSection(page, 'visit');
  // The visit's rings: lighting Avery shares her entry; Morgan's own history is a chip.
  await page.getByLabel('Avery · Stroke').click();
  await expect(page.getByLabel('Avery · Stroke')).toHaveAttribute('aria-checked','true');
  await page.getByLabel('Morgan · Heart disease').click();
  await expect(page.getByLabel('Morgan · Heart disease')).toHaveAttribute('aria-checked','true');
  const paper = page.locator('.visit-paper');
  await expect(paper).toContainText('Stroke');
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await expect(page.getByText('Avery · Stroke · pending verification')).toBeVisible();
  await expect(paper).not.toContainText('Stroke');
  await expect(paper).toContainText('Heart disease');
  await page.evaluate(()=>{window.print=()=>{window.printedBrief=document.querySelector('.visit-paper').textContent;};});
  await page.getByRole('button',{name:'Print brief'}).click();
  await expect.poll(()=>page.evaluate(()=>window.printedBrief)).toContain('Heart disease');
  expect(await page.evaluate(()=>window.printedBrief)).not.toContain('Stroke');
  const downloading=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download summary'}).click();
  const download=await downloading;
  const file=await readFile(await download.path(),'utf8');
  expect(file).toContain('Heart disease');
  expect(file).not.toContain('Stroke');
  await page.getByRole('button',{name:'Create visit link'}).click();
  const local=await context.newPage();
  await local.goto(await page.getByRole('link',{name:'Open recipient view'}).getAttribute('href'));
  await expect(local.locator('.visit-paper')).toContainText('Heart disease');
  await expect(local.locator('.visit-paper')).not.toContainText('Stroke');
  await local.close();
  const other=await browser.newContext();
  try {
    const relative=await other.newPage();
    await relative.goto(url);
    await relative.getByRole('button',{name:'Keep my existing entry private'}).click();
    await expect(relative.getByRole('heading',{name:'Response recorded'})).toBeVisible();
  } finally { await other.close(); }
  await context.setOffline(false);
  await expect(page.getByText('Avery · Stroke · pending verification')).toHaveCount(0);
  await expect(page.getByLabel('Avery · Stroke')).toHaveCount(0);
  await page.reload();
  await page.getByText('Record or correct family history',{exact:true}).click();
  await expect(page.locator('.care-items')).toContainText('Hidden from summaries');
  await expect(page.getByLabel('Avery · Stroke')).toHaveCount(0);
});

test('unverified expired invitations from an older version remain withheld until explicit owner review', async ({page})=>{
  const url = await inviteForExistingEntry(page,'device');
  const id = new URL(url).hash.split('/')[2];
  // This is the original owner-record format. It has no stored privacy decision.
  await page.evaluate(id=>{
    const key='ramas.handoff.owner.v1.'+id;
    const old=JSON.parse(localStorage.getItem(key));
    old.expires=Math.floor(Date.now()/1000)-1;
    delete old.privacyDecision;
    localStorage.setItem(key,JSON.stringify(old));
  },id);
  await openSection(page, 'visit');
  await expect(page.getByText('Avery · Stroke · pending verification',{exact:false}).first()).toBeVisible();
  await expect(page.getByLabel('Avery · Stroke')).toHaveCount(0);
  await expect(page.getByLabel('Morgan · Heart disease')).toBeVisible();
  const retained=await page.evaluate(id=>JSON.parse(localStorage.getItem('ramas.handoff.owner.v1.'+id)),id);
  expect(retained.closed).toBe(true);
  expect(retained).not.toHaveProperty('secret');
  expect(retained.meta.observation).not.toHaveProperty('condition');
  await page.reload();
  await page.getByText('Review expired or closed invitation').click();
  await page.getByRole('button',{name:'I confirmed permission with the relative'}).click();
  await expect(page.getByLabel('Avery · Stroke')).toBeVisible();
  await expect(page.getByLabel('Avery · Stroke')).not.toBeChecked();
  await expect(page.getByText('pending verification',{exact:false})).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Avery · Stroke')).toBeVisible();
});

test('the static edition explains local-only links for invitations and visit briefs', async ({page, context}) => {
  // Static hosts can return their HTML landing page even for unknown API paths.
  await context.route('**/exchange', route => route.fulfill({
    contentType: 'text/html', body: '<html><title>Ramas</title></html>'
  }));
  await page.goto('/#family');
  await page.getByText('Ask a relative to check their entry', {exact:true}).click();
  for (const kind of ['invitation', 'visit']) {
    if (kind === 'visit') await openSection(page, 'visit');
    const form = page.locator(kind === 'visit' ? '[data-visit=share]' : '[data-sharing=invite]');
    const mode = form.getByLabel('Where will it open?');
    await expect(mode).toHaveAccessibleDescription(/connected service, which is unavailable/);
    await expect(mode.locator('option[value=connected]')).toBeDisabled();
    await expect(mode).toHaveValue('device');
    await form.getByRole('button', {name:kind === 'visit' ? 'Create visit link' : 'Create invitation'}).click();
    const link = page.getByRole('link', {name:'Open recipient view'});
    await expect(link).toHaveAttribute('href', /#access\/device\//);
    const reader = await context.newPage();
    await reader.goto(await link.getAttribute('href'));
    await expect(reader.getByText('Device-only access', {exact:false})).toBeVisible();
    await reader.close();
  }
});

test('a connected invitation opens in another browser profile with the default URL', async ({page, browser}) => {
  await page.goto('/#family');
  await page.getByText('Ask a relative to check their entry', {exact:true}).click();
  const form = page.locator('[data-sharing=invite]');
  const mode = form.getByLabel('Where will it open?');
  await expect(mode.locator('option[value=connected]')).toBeEnabled();
  await mode.selectOption('connected');
  await form.getByRole('button', {name:'Create invitation'}).click();
  const link = page.getByRole('link', {name:'Open recipient view'});
  await expect(link).toHaveAttribute('href', /#access\/connected\//);
  const other = await browser.newContext();
  try {
    const reader = await other.newPage();
    await reader.goto(await link.getAttribute('href'));
    await expect(reader.getByRole('heading', {name:/Review your entry/})).toBeVisible();
  } finally {
    await other.close();
  }
});

test('a patient selects a relative’s history, receives a separate clinician review and revokes the connected brief',async({page,browser})=>{
  await startTree(page);
  await openSection(page, 'visit');
  await addHistory(page, {person:'Avery', condition:'type2-diabetes', search:'T2D', age:42});
  await page.getByLabel('Avery · Type 2 diabetes').click();
  const preview=page.locator('[data-preview]');
  await expect(preview).toContainText('Type 2 diabetes');
  await expect(preview).toContainText('mother');
  await expect(preview).not.toContainText('Avery');
  // The brief carries the family history signals and a pedigree, still without the relative's name.
  await expect(preview.locator('.paper-signals')).toContainText('Diabetes test: family history and other risk factors');
  await expect(preview.locator('.paper-signals')).toContainText('Mother · Type 2 diabetes at 42');
  await expect(preview.locator('.genogram svg')).toBeVisible();
  await expect(preview.locator('.genogram')).toContainText('Type 2 diabetes, 42');
  const share=page.locator('[data-visit=share]');
  await share.locator('[name=mode]').selectOption('connected');
  await share.locator('[name=review]').check();
  await share.getByRole('button',{name:'Create visit link'}).click();
  const managed=page.locator('ramas-visit .access-row').first();
  const recipientURL=await managed.getByRole('link',{name:'Open recipient view'}).getAttribute('href');
  const other=await browser.newContext();
  try {
    const clinician=await other.newPage();
    await clinician.goto(recipientURL);
    await expect(clinician.locator('.visit-paper')).toContainText('Age at onset 42');
    await expect(clinician.locator('.visit-paper')).not.toContainText('Avery');
    await expect(clinician.locator('.visit-paper .genogram svg')).toBeVisible();
    await expect(clinician.locator('.visit-paper .paper-signals')).toContainText('Diabetes test');
    await expect(clinician.locator('.main-nav')).toHaveCount(0);
    await clinician.getByLabel('Review outcome').selectOption({label:'More information needed'});
    await clinician.getByLabel('Feedback for the patient').fill('Bring the original family record.');
    await clinician.getByRole('button',{name:'Send review response'}).click();
    await expect(clinician.getByRole('heading',{name:'Response recorded'})).toBeVisible();
    await managed.getByRole('button',{name:'Check response'}).click();
    await expect(managed).toContainText('Bring the original family record.');
    await managed.getByRole('button',{name:'Revoke link'}).click();
    await expect(managed).toContainText('Link revoked.');
    await clinician.reload();
    await expect(clinician.getByRole('heading',{name:'Link unavailable'})).toBeVisible();
  } finally { await other.close(); }
});

test('a relative can respond once and the owner can apply a private correction',async({page,context})=>{
  await startTree(page);
  await page.getByText('Ask a relative to check their entry',{exact:true}).click();
  await page.getByRole('button',{name:'Create invitation'}).click();
  const managed=page.locator('ramas-sharing .access-row').first();
  const link=await managed.getByRole('link',{name:'Open recipient view'}).getAttribute('href');
  const reader=await context.newPage();
  await reader.goto(link);
  await reader.getByLabel('Health history').selectOption('stroke');
  await reader.getByLabel('Age at onset, if known').fill('51');
  await reader.getByRole('button',{name:'Accept and return entry'}).click();
  await expect(reader.getByRole('heading',{name:'Response recorded'})).toBeVisible();
  await reader.reload();
  await expect(reader.getByRole('heading',{name:'Link unavailable'})).toBeVisible();
  await reader.close();
  await managed.getByRole('button',{name:'Check response'}).click();
  await managed.getByRole('button',{name:'Apply reviewed response'}).click();
  await openSection(page, 'visit');
  await expect(page.locator('ramas-visit')).toContainText('No history entries selected.');
  await page.getByText('Record or correct family history',{exact:true}).click();
  await expect(page.locator('.care-items')).toContainText('Hidden from summaries');
  await expect(page.locator('.care-items')).toContainText('Stroke');
});

test('a relative can withdraw an existing entry from future briefs without returning new medical details',async({page,context})=>{
  await startTree(page);
  await openSection(page, 'visit');
  await addHistory(page, {person:'Avery', condition:'stroke'});
  await page.getByLabel('Avery · Stroke').click();
  await page.getByRole('button',{name:'Create visit link'}).click();
  const issued=page.locator('ramas-visit .access-row');
  await expect(issued.getByRole('button',{name:'Check response'})).toHaveCount(0);
  const reader=await context.newPage();
  await reader.goto(await issued.getByRole('link').getAttribute('href'));
  await expect(reader.getByText('The patient shared this brief for reading only.')).toBeVisible();
  await reader.keyboard.press('Tab');
  await reader.keyboard.press('Enter');
  await expect(reader.locator('main')).toBeFocused();
  await expect(reader).toHaveURL(/#access\//);
  await reader.close();
  await openSection(page, 'family');
  await page.getByText('Ask a relative to check their entry',{exact:true}).click();
  await page.getByLabel('Entry to review').selectOption({label:'Stroke'});
  await page.getByRole('button',{name:'Create invitation'}).click();
  const link=await page.locator('ramas-sharing .access-row a').getAttribute('href');
  const relative=await context.newPage();
  await relative.goto(link);
  await relative.getByRole('button',{name:'Keep my existing entry private'}).click();
  await expect(relative.getByRole('heading',{name:'Response recorded'})).toBeVisible();
  await relative.close();
  await openSection(page, 'visit');
  await expect(page.locator('ramas-visit .visit-paper')).toBeVisible();
  await expect(page.locator('ramas-visit [data-entries]')).toHaveCount(0);
  await page.getByText('Record or correct family history',{exact:true}).click();
  await page.getByRole('button',{name:'Edit history entry'}).click();
  await expect(page.getByLabel('Private at the relative’s request')).toBeDisabled();
});

test('on a phone the visit stays within the screen and the rings change who the visit is for', async ({page})=>{
  await page.setViewportSize({width:375, height:812});
  await page.goto('/#visit');
  const rings = page.locator('ramas-visit .kin-rings');
  await expect(rings).toBeVisible();
  await expect(page.locator('ramas-visit .genogram svg')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  // Elena is Rosa's mother: first ring. Lighting her puts her colorectal cancer in the brief.
  const elena = rings.getByRole('checkbox',{name:/^Elena · Colorectal cancer · Mother/});
  await elena.click();
  await expect(elena).toHaveAttribute('aria-checked','true');
  await expect(page.locator('ramas-visit .paper-records')).toContainText('Colorectal cancer');
  await page.getByRole('button',{name:/Leave Colorectal cancer of Elena out/}).click();
  await expect(rings.getByRole('checkbox',{name:/^Elena · /})).toHaveAttribute('aria-checked','false');
  // The centre opens a list of people; choosing Ana re-centres the rings on her.
  await page.getByRole('button',{name:/The visit is for Rosa/}).click();
  await page.locator('.kin-picker').getByRole('button',{name:'Ana'}).click();
  await expect(page.getByRole('button',{name:/The visit is for Ana/})).toBeVisible();
  await expect(page.locator('ramas-visit .visit-paper h2')).toHaveText('Ana');
  await expect(rings.locator('.kin-tag')).toContainText(['First-degree','Second-degree','Further blood relatives']);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
