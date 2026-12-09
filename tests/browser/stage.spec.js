import { expect, test } from '@playwright/test';

const stage = page => page.locator('.stage');
const card = (page, title) => page.locator('.signal-card', { has: page.getByRole('heading', { name: title }) });

test('each person reads their own family history signals from the four-layer query', async ({ page }) => {
  await page.goto('/#family');
  const readout = page.locator('.stage-readout');
  // A fresh profile builds the store, its catalog and indexes before the first read.
  await expect(readout.getByRole('heading', { name: 'Ana’s family history' })).toBeVisible({ timeout: 20000 });
  await expect(card(page, /Premature cardiovascular disease/).locator('.verdict')).toHaveText('No signal');
  await expect(card(page, /Premature cardiovascular disease/)).toContainText('Mateo (grandfather)');
  await expect(card(page, /Colorectal cancer/).locator('.verdict')).toHaveText('Signal');
  await expect(card(page, /Colorectal cancer/)).toContainText('from age 37');
  await expect(card(page, /Amsterdam II/).locator('.verdict')).toHaveText('Signal');
  await expect(readout).toContainText('has not been clinically reviewed');

  await page.locator('.genealogy [data-action="person"][data-id="rosa"]').click();
  await expect(readout.getByRole('heading', { name: 'Rosa’s family history' })).toBeVisible();
  await expect(card(page, /Premature cardiovascular disease/).locator('.verdict')).toHaveText('Signal');

  await page.locator('.genealogy [data-action="person"][data-id="luis"]').click();
  await expect(readout.getByRole('heading', { name: 'Luis’s family history' })).toBeVisible();
  await expect(readout.locator('.verdict.signal')).toHaveCount(0);
});

test('tracing a signal highlights its evidence and shows the Cypher that found it', async ({ page }) => {
  await page.goto('/#family');
  const lynch = card(page, /Amsterdam II/);
  await lynch.getByRole('button', { name: /Trace through the layers/ }).click();
  await expect(card(page, /Amsterdam II/)).toHaveClass(/active/);
  for (const id of ['tomas', 'elena', 'irene']) {
    await expect(page.locator(`.genealogy .person-node.evidence[data-id="${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator('.genealogy .edge.evidence-path[data-parent="elena"][data-child="irene"]')).toHaveCount(1);
  const query = page.locator('.query-panel[data-query="signals"]');
  await expect(query).toContainText('[:COUNTS]');
  await expect(query).toContainText('[:IS_A*0..2]');
  await expect(query).toContainText('$subject = "ana"');
  await expect(query.locator('.cypher span.lit[data-phase="result"]').first()).toBeVisible();
});

test('the naive walk reaches Luis and Irene and changing a parent link cuts Ana’s signals', async ({ page }) => {
  await page.goto('/#family');
  await stage(page).getByRole('button', { name: 'Naive walk' }).click();
  await expect(stage(page)).toContainText('Naive walk reaches 7');
  await expect(stage(page)).toContainText('5 eligible');
  await expect(stage(page)).toContainText('+2 the rule would not suggest: Irene, Luis');
  await expect(page.locator('.genealogy .person-node.leaked')).toHaveCount(2);
  await expect(page.locator('.query-panel[data-query="naive"]')).toContainText('[:PARENT_OF*1..3]-');
  await stage(page).getByRole('button', { name: 'Directed rule' }).click();
  await expect(page.locator('.genealogy .person-node.leaked')).toHaveCount(0);

  await page.getByRole('button', { name: /Adoptive/ }).click();
  await expect(card(page, /Colorectal cancer/).locator('.verdict')).toHaveText('No signal');
  await expect(card(page, /Amsterdam II/).locator('.verdict')).toHaveText('No signal');
  await page.getByRole('button', { name: /Biological/ }).click();
  await expect(card(page, /Colorectal cancer/).locator('.verdict')).toHaveText('Signal');
});

test('a person card opens on keyboard focus and as a sheet after a tap', async ({ page, browser }) => {
  await page.goto('/#family');
  await page.locator('.genealogy [data-action="person"][data-id="irene"]').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const details = page.locator('#node-card.open');
  await expect(details).toContainText('Irene');
  await expect(details).toContainText('Endometrial cancer · onset 45');
  await expect(details).toContainText('History incomplete');

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const mobile = await phone.newPage();
  await mobile.goto('/#family');
  await mobile.locator('.genealogy [data-action="person"][data-id="mateo"]').tap();
  const sheet = mobile.locator('#node-card.open.sheet');
  await expect(sheet).toContainText('Heart disease · onset 52');
  await sheet.getByRole('button', { name: 'Close details' }).tap();
  await expect(mobile.locator('#node-card.open')).toHaveCount(0);
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await phone.close();
});

test('the layered 3D view opens, keeps people selectable and returns to the 2D graph', async ({ page }) => {
  await page.goto('/#family');
  await stage(page).getByRole('button', { name: 'Layers 3D' }).click();
  const host = page.locator('.strata-host');
  await expect(host.locator('canvas').or(host.locator('.strata-fallback'))).toBeVisible();
  if (await host.locator('canvas').count()) {
    await expect(host.getByText('4 · Rules and guidelines', { exact: false })).toBeVisible();
  }
  await stage(page).getByRole('group', { name: 'People' }).getByRole('button', { name: 'Rosa' }).click();
  await expect(page.getByRole('heading', { name: 'Rosa’s family history' })).toBeVisible();
  await stage(page).getByRole('button', { name: 'Directed rule' }).click();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(8);
});
