import { expect, test } from '@playwright/test';
import { openTab } from './helpers.js';

// People appear in the graph and in the side list; the tests act on the graph.
const selector = (action, id) => (action === 'person' ? '.genealogy ' : '') + '[data-action="' + action + '"]' + (id ? '[data-id="' + id + '"]' : '');

test('both documented paths can be inspected without changing notice eligibility', async ({ page }) => {
  await page.goto('/#family');
  const routes = page.getByRole('group', { name: 'Documented paths' });
  const highlighted = (parent, child) =>
    page.locator(`.genealogy .edge.in-path[data-parent="${parent}"][data-child="${child}"]`);
  await expect(routes.getByRole('button', { name: 'Via Elena' })).toHaveAttribute('aria-pressed', 'true');
  await expect(highlighted('elena','rosa')).toHaveCount(1);
  const mateo = routes.getByRole('button', { name: 'Via Mateo' });
  await mateo.focus();
  await page.keyboard.press('Space');
  await expect(mateo).toBeFocused();
  await expect(mateo).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.route-list span')).toHaveText(['Rosa','Mateo','Tomás','Ana']);
  await expect(highlighted('elena','rosa')).toHaveCount(0);
  await expect(highlighted('mateo','rosa')).toHaveCount(1);
  await expect(highlighted('mateo','tomas')).toHaveCount(1);
  await expect(highlighted('tomas','ana')).toHaveCount(1);
  await page.locator(selector('consent')).click();
  await expect(page.locator('input[name="recipient"][value="ana"]')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.locator(selector('person','rosa')).click();
  await expect(routes).toHaveCount(0);
  await page.locator(selector('person','ana')).click();
  await expect(routes.getByRole('button', { name: 'Via Elena' })).toHaveAttribute('aria-pressed', 'true');
});

test('Ana’s inspector distinguishes a permitted branch from a documented family path', async ({ page }) => {
  await page.goto('/#family');
  const routes = page.getByRole('group', {name:'Documented paths'});
  const elena = routes.getByRole('button', {name:/Via Elena/});
  const mateo = routes.getByRole('button', {name:/Via Mateo/});
  const inspector = page.getByRole('complementary', {name:'Ana'});
  await expect(elena).toHaveAttribute('aria-pressed', 'true');
  await expect(mateo).toBeVisible();
  await elena.click();

  const branches = page.locator('[data-sharing=branches]');
  await page.getByText('Limit the letter to some branches', {exact:true}).click();
  await branches.getByLabel(/Allow all biological branches/).uncheck();
  await branches.getByLabel('Through Mateo').check();
  await branches.getByRole('button', {name:'Save permissions'}).click();
  await expect(mateo).toHaveAttribute('aria-pressed', 'true');
  await expect(mateo).toHaveText(/Permitted branch/);
  await expect(elena).toHaveText(/Outside permitted branches/);
  await expect(inspector.locator('.route-list span')).toHaveText(['Rosa','Mateo','Tomás','Ana']);
  await expect(inspector).toContainText('This path makes Ana eligible');

  await elena.click();
  await expect(inspector.locator('.route-list span')).toHaveText(['Rosa','Elena','Tomás','Ana']);
  await expect(inspector).toContainText('This family path is outside the branches Rosa permits');
  await expect(inspector).toContainText('Ana is eligible through another permitted path');
  const modal = page.getByRole('dialog');
  await page.getByRole('button', {name:'Choose recipients'}).click();
  await modal.locator('input[value="ana"]').check();
  await modal.locator(selector('approve')).click();
  await expect(modal.locator(selector('revoke','ana'))).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(elena).toHaveAttribute('aria-pressed','true');
  await expect(inspector).toContainText('This family path is outside the branches Rosa permits');
});

test('legacy bookmarks open the equivalent English network', async ({ page }) => {
  for (const [legacy, canonical, heading] of [
    ['territorio','territory','Community health signals'],
    ['familia','family','Rosa’s family network'],
  ]) {
    await page.goto('/#' + legacy);
    await expect(page).toHaveURL(new RegExp('#' + canonical + '$'));
    await expect(page.getByRole('heading', { level:1, name:heading })).toBeVisible();
    // Community network is reachable by its address but is no longer in the menu.
    if (canonical === 'family') await expect(page.locator('.main-nav [aria-current="page"]')).toHaveAttribute('data-nav',canonical);
  }
});

test('the family graph can change and reopen offline in durable storage', async ({ page, context }) => {
  await page.goto('/#family');
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.locator(selector('filiation', 'adoptive')).click();
  await expect(page.locator(selector('filiation', 'adoptive'))).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator(selector('filiation', 'adoptive'))).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Offline', { exact: true })).toBeVisible();
  await page.locator(selector('consent')).click();
  await expect(page.locator('input[name="recipient"][value="ana"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator(selector('filiation', 'biological')).click();
  await expect(page.locator(selector('filiation', 'biological'))).toHaveAttribute('aria-pressed', 'true');
});

test('Rosa authorizes a chosen recipient and can withdraw the simulated delivery', async ({ page }) => {
  await page.goto('/#family');
  await page.locator(selector('consent')).click();
  const modal = page.getByRole('dialog');
  await expect(modal.locator(selector('approve'))).toBeDisabled();
  const preview = modal.getByRole('region', { name:'Letter preview' });
  await expect(preview).toBeVisible();
  const previewText = await preview.locator('p').innerText();
  expect(previewText).toContain('familial hypercholesterolemia');
  const previewSource = await preview.getByRole('link').getAttribute('href');
  expect(previewSource).toBe('https://www.cdc.gov/cascade-testing/about/index.html');
  await modal.locator('input[value="ana"]').check();
  await modal.locator(selector('approve')).click();
  await expect(modal.locator(selector('revoke', 'ana'))).toBeVisible();
  await expect(modal.locator('[data-action="revoke"]')).toHaveCount(1);
  await modal.locator(selector('inbox', 'ana')).click();
  const delivered = modal.getByRole('region', { name:'Family letter' });
  await expect(delivered).toBeVisible();
  await expect(delivered.locator('p')).toHaveText(previewText);
  await expect(delivered.getByRole('link')).toHaveAttribute('href',previewSource);
  await modal.locator(selector('consent-back')).click();
  await modal.locator(selector('revoke', 'ana')).click();
  await expect(modal.locator('input[value="ana"]')).not.toBeChecked();
  await modal.locator(selector('inbox', 'ana')).click();
  await expect(modal.getByText('No letter is authorized for Ana.')).toBeVisible();
});

test('removing a shared-place edge preserves counts and writes nothing to a server', async ({ page }) => {
  const writes = [];
  page.on('request', req => { if (!['GET', 'HEAD'].includes(req.method())) writes.push(req.url()); });
  await page.goto('/#territory');
  await expect(page.getByText(/Lookout and Riverside both use Central Market/)).toBeVisible();
  const riversideCount = page.getByText(/20 published reports of fever/);
  await expect(riversideCount).toBeVisible();
  const comparison = page.locator(selector('comparison', 'removed'));
  await comparison.click();
  await expect(comparison).toHaveAttribute('aria-pressed', 'true');
  await expect(riversideCount).toBeVisible();
  await expect(page.getByText(/No shared-place cluster appears/)).toBeVisible();
  await page.locator(selector('comparison', 'original')).click();
  await expect(page.getByText(/Lookout and Riverside both use Central Market/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Riverside, On alert'})).toBeVisible();
  await page.locator(selector('publication')).click();
  await expect(page.getByRole('dialog')).toContainText('Riverside');
  await page.keyboard.press('Escape');
  expect(writes).toEqual([]);
});

test('approved wording stays with its recipient and muted inboxes respect withdrawal', async ({page}) => {
  await page.goto('/#family');
  await page.getByRole('button',{name:'Choose recipients'}).click();
  const modal = page.getByRole('dialog');
  const wording = modal.getByRole('combobox',{name:'Letter wording'});
  const preview = modal.getByRole('region',{name:'Letter preview'});
  await modal.getByRole('checkbox',{name:/Ana/}).check();
  await wording.selectOption('general');
  const generalText = await preview.locator('p').innerText();
  await expect(preview).not.toContainText('hypercholesterolemia');
  await modal.getByRole('button',{name:'Authorize 1 letter'}).click();
  await expect(modal.getByRole('button',{name:'Withdraw Ana’s letter'})).toBeVisible();
  await wording.selectOption('condition');
  await modal.getByRole('checkbox',{name:/Mía/}).check();
  await modal.getByRole('button',{name:'Authorize 1 letter'}).click();
  await modal.getByRole('button',{name:'Preview what Ana receives'}).click();
  const received = modal.getByRole('region',{name:'Family letter'});
  await expect(received.locator('p')).toHaveText(generalText);
  await modal.getByRole('button',{name:'Opt out of family letters'}).click();
  await expect(received).toHaveCount(0);
  await expect(modal.getByRole('button',{name:'Opt back in'})).toBeFocused();
  await modal.getByRole('button',{name:'Back to recipients'}).click();
  await modal.getByRole('button',{name:'Withdraw Ana’s letter'}).click();
  await expect(modal.getByRole('checkbox',{name:/Ana/})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Choose recipients'}).click();
  await modal.getByRole('button',{name:'Preview what Ana receives'}).click();
  await modal.getByRole('button',{name:'Opt back in'}).click();
  await expect(modal).toContainText('No letter is authorized');
  await modal.getByRole('button',{name:'Back to recipients'}).click();
  await modal.getByRole('button',{name:'Preview what Mía receives'}).click();
  await expect(received).toContainText('familial hypercholesterolemia');
});

test('both workspaces are usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#family');
  await expect(page.locator(selector('consent'))).toBeVisible();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  expect(await fits()).toBe(true);
  await page.goto('/#territory');
  await expect(page.locator(selector('comparison', 'removed'))).toBeVisible();
  expect(await fits()).toBe(true);
});

test('Relate 1.6: previewing the other parent link explains the change and saves nothing', async ({ page }) => {
  await page.goto('/#family');
  await expect(page.locator(selector('filiation', 'biological'))).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Preview the other link without saving' }).click();
  const preview = page.locator('.filiation-preview');
  await expect(preview).toContainText('If Tomás and Ana’s link were adoptive');
  await expect(preview).toContainText('Ana would no longer qualify for Rosa’s notice.');
  await expect(preview).toContainText('Family pattern of Lynch syndrome cancers (Amsterdam II)');
  await expect(preview).toContainText('rolled it back');
  // Still biological, before and after a reload: the preview wrote nothing.
  await expect(page.locator(selector('filiation', 'biological'))).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator(selector('filiation', 'biological'))).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, 'Signals');
  await expect(page.locator('.query-panel .query-meta').last()).toContainText('Relate classify: read-only plan');
});
