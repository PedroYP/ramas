import { expect, test } from '@playwright/test';
import { graphPerson, openPeople, openTab, signalItem } from './helpers.js';

const stage = page => page.locator('.stage');

test('each person reads their own family history signals from the four-layer query', async ({ page }) => {
  await page.goto('/#family');
  await openTab(page, 'Signals');
  const readout = page.locator('.stage-readout');
  // A fresh profile builds the store, its catalog and indexes before the first read.
  await expect(readout.getByRole('heading', { name: 'Ana’s family history' })).toBeVisible({ timeout: 20000 });
  await expect(signalItem(page, 'crc-fdr')).toContainText('Talk to a clinician');
  await expect(signalItem(page, 'crc-fdr')).toContainText('from age 37');
  await expect(signalItem(page, 'lynch-amsterdam-ii')).toBeVisible();
  // Signals that do not apply are folded away, with their reason one click down.
  await expect(signalItem(page, 'ascvd-premature-fdr')).toHaveCount(0);
  await readout.getByText(/Checked, nothing found/).click();
  await expect(readout.locator('.quiet-checks')).toContainText('Mateo (grandfather)');
  await expect(readout).toContainText('has not been clinically reviewed');

  await graphPerson(page, 'rosa').click();
  await expect(readout.getByRole('heading', { name: 'Rosa’s family history' })).toBeVisible();
  await expect(signalItem(page, 'ascvd-premature-fdr')).toBeVisible();

  // Luis's side of the family: his father's early heart attack, his mother's breast cancer.
  await graphPerson(page, 'luis').click();
  await expect(readout.getByRole('heading', { name: 'Luis’s family history' })).toBeVisible();
  await expect(signalItem(page, 'ascvd-premature-fdr')).toContainText('Ramón');

  // Sofía is adopted: no inherited signals, and Ramas says why.
  await graphPerson(page, 'sofia').click();
  await expect(readout.getByRole('heading', { name: 'Sofía’s family history' })).toBeVisible();
  await expect(readout.locator('.readout-callout')).toContainText('adoptive');
  await expect(readout.locator('.signal-item .tag.talk')).toHaveCount(0);
});

test('tracing a signal keeps its card in view, marks it and shows the Cypher that found it', async ({ page }) => {
  await page.goto('/#family');
  await openTab(page, 'Signals');
  const lynch = signalItem(page, 'lynch-amsterdam-ii');
  await lynch.locator('.signal-row').click();
  await expect(lynch.locator('.signal-row')).toHaveAttribute('aria-expanded', 'true');
  await lynch.getByRole('button', { name: /Trace through the layers/ }).click();
  await expect(lynch).toHaveClass(/tracing/);
  await expect(lynch.locator('.tracing-label')).toHaveText('Tracing');
  await expect(lynch).toBeInViewport();
  for (const id of ['tomas', 'elena', 'irene']) {
    await expect(page.locator(`.genealogy .person-node.evidence[data-id="${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator('.genealogy .edge.evidence-path[data-parent="elena"][data-child="irene"]')).toHaveCount(1);
  const query = page.locator('.query-panel[data-query="signals"]');
  await expect(query).toContainText('[:COUNTS]');
  await expect(query).toContainText('[:IS_A*0..2]');
  await expect(query).toContainText('$subject = "ana"');
  // The explanation of the rule opens in the panel and returns to the signals.
  await lynch.getByRole('button', { name: 'How this rule works' }).click();
  await expect(page.getByRole('heading', { name: 'Family pattern of Lynch syndrome cancers (Amsterdam II)' })).toBeVisible();
  await expect(page.locator('.learn-card')).toContainText('Vasen');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(signalItem(page, 'lynch-amsterdam-ii')).toHaveClass(/tracing/);
});

test('people without a simple tie to Rosa read through a nearer relative, and the legend closes on an outside click', async ({ page }) => {
  await page.goto('/#family');
  await expect(graphPerson(page, 'gloria')).toContainText('Luis’s mother');
  await expect(graphPerson(page, 'irene')).toContainText('Elena’s daughter');
  await graphPerson(page, 'lucia').click();
  await expect(page.locator('.person-identity')).toContainText('Luis’s sister · Rosa’s sister-in-law');
  const people = await openPeople(page);
  await people.getByRole('searchbox').fill('ram');
  await expect(people.getByRole('button')).toHaveCount(1);
  await people.getByRole('button', { name: /Ramón/ }).click();
  await expect(page.locator('#person-heading')).toHaveText('Ramón');
  await expect(people).toBeHidden();
  const legend = page.locator('[data-popover="legend"]');
  await legend.locator('summary').click();
  await expect(legend).toHaveAttribute('open', '');
  await page.locator('.panel-body').click({ position: { x: 10, y: 10 } });
  await expect(legend).not.toHaveAttribute('open', '');
});

test('selecting a person dims everyone outside their family path', async ({ page }) => {
  await page.goto('/#family');
  await expect(page.locator('.genealogy.focused')).toHaveCount(1);
  await expect(page.locator('.genealogy .person-node.related[data-id="tomas"]')).toHaveCount(1);
  await expect(page.locator('.genealogy .person-node.related[data-id="sofia"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.genealogy.focused')).toHaveCount(0);
});

test('the naive walk reaches Luis’s family and Irene, and changing a parent link cuts Ana’s signals', async ({ page }) => {
  await page.goto('/#family');
  await stage(page).getByRole('button', { name: 'Naive walk' }).click();
  await expect(stage(page)).toContainText('Naive walk reaches 9');
  await expect(stage(page)).toContainText('5 eligible');
  await expect(stage(page)).toContainText('+4 the rule would not suggest: Gloria, Irene, Luis, Ramón');
  await expect(page.locator('.genealogy .person-node.leaked')).toHaveCount(4);
  await expect(page.locator('.query-panel[data-query="naive"]')).toHaveCount(0);
  await openTab(page, 'Signals');
  await expect(page.locator('.query-panel[data-query="naive"]')).toContainText('[:PARENT_OF*1..3]-');
  await stage(page).getByRole('button', { name: 'Directed rule' }).click();
  await expect(page.locator('.genealogy .person-node.leaked')).toHaveCount(0);

  await openTab(page, 'Person');
  await page.getByRole('button', { name: /Adoptive/ }).click();
  await openTab(page, 'Signals');
  await expect(signalItem(page, 'crc-fdr')).toHaveCount(0);
  await expect(signalItem(page, 'lynch-amsterdam-ii')).toHaveCount(0);
  await openTab(page, 'Person');
  await page.getByRole('button', { name: /Biological/ }).click();
  await openTab(page, 'Signals');
  await expect(signalItem(page, 'crc-fdr')).toBeVisible();
});

test('a person card opens on keyboard focus, and a long press opens the person’s actions', async ({ page, browser }) => {
  await page.goto('/#family');
  await graphPerson(page, 'irene').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const details = page.locator('#node-card.open');
  await expect(details).toContainText('Irene');
  await expect(details).toContainText('Endometrial cancer · onset 45');
  await expect(details).toContainText(/history incomplete/i);
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Actions for Irene' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Mother' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const mobile = await phone.newPage();
  await mobile.goto('/#family');
  // On a phone the graph opens framed on the selected person; "Whole family" shows everyone.
  await mobile.getByRole('button', { name: 'Whole family' }).tap();
  const mateo = graphPerson(mobile, 'mateo');
  await mateo.tap();
  await expect(mobile.locator('#person-heading')).toHaveText('Mateo');
  const box = await mateo.boundingBox();
  await mateo.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 });
  await expect(mobile.getByRole('menu', { name: 'Actions for Mateo' })).toBeVisible();
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await phone.close();
});

test('the layered 3D view opens, shows one layer at a time, explains nodes and returns to the 2D graph', async ({ page }) => {
  await page.goto('/#family');
  await stage(page).getByRole('button', { name: 'Layers 3D' }).click();
  const host = page.locator('.strata-host');
  await expect(host.locator('canvas').or(host.locator('.strata-fallback'))).toBeVisible();
  if (await host.locator('canvas').count()) {
    await expect(host.getByText('4 · Rules and guidelines', { exact: false })).toBeVisible();
    await host.getByRole('button', { name: '3 Disease ontology' }).click();
    await expect(host.getByRole('button', { name: '3 Disease ontology' })).toHaveAttribute('aria-pressed', 'true');
    await host.locator('.strata-node.pickable', { hasText: /^Lynch syndrome$/ }).click();
    await expect(page.getByRole('heading', { name: 'Lynch syndrome', level: 3 })).toBeVisible();
    await expect(page.locator('.learn-card')).toContainText('MONDO:0005835');
    await host.getByRole('button', { name: 'All layers' }).click();
  }
  await (await openPeople(page)).locator('[data-action="person"][data-id="rosa"]').click();
  await openTab(page, 'Signals');
  await expect(page.getByRole('heading', { name: 'Rosa’s family history' })).toBeVisible();
  await stage(page).getByRole('button', { name: 'Directed rule' }).click();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(12);
});

test('the expanded details show care advice from official sources, one card at a time, with its reasons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#family');
  await page.locator('.panel-expand').click();
  const carousel = page.locator('[data-care-carousel]');
  await expect(carousel).toBeVisible();
  await expect(carousel).toContainText('not a personal medical recommendation');
  await expect(carousel.locator('.care-basis')).toHaveText(/From your family history|For your diagnosis|Because of a risk factor|For your family|For everyone/);
  await expect(carousel.locator('.care-why li').first()).not.toBeEmpty();
  expect(await carousel.locator('.source-link').getAttribute('href')).toMatch(/^https:\/\//);
  const counter = carousel.locator('.care-nav span');
  const total = (await counter.textContent()).split('/')[1].trim();
  await expect(counter).toHaveText(`1 / ${total}`);
  await page.getByRole('button', { name: 'Next advice' }).click();
  await expect(counter).toHaveText(`2 / ${total}`);
  await page.getByRole('button', { name: 'Previous advice' }).click();
  await page.getByRole('button', { name: 'Previous advice' }).click();
  await expect(counter).toHaveText(`${total} / ${total}`);
  await expect(page.getByRole('button', { name: 'Previous advice' })).toBeFocused();
});

test('3D labels stay under the People list and the expanded details', async ({ page }) => {
  await page.goto('/#family');
  await page.getByRole('button', { name: 'Layers 3D' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.strata-host > div')].some(div => div.children.length > 5), null, { timeout:20000 });
  const labelsOnTop = selector => page.evaluate(selector => {
    const box = document.querySelector(selector).getBoundingClientRect();
    const layer = [...document.querySelectorAll('.strata-host > div')].find(div => div.children.length > 5);
    return [...layer.children].filter(el => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (!r.width || x < box.left || x > box.right || y < box.top || y > box.bottom) return false;
      const top = document.elementFromPoint(x, y);
      return top && (el === top || el.contains(top));
    }).map(el => el.textContent.trim());
  }, selector);
  await page.locator('summary', { hasText:'People' }).click();
  expect(await labelsOnTop('[data-popover][open] > :not(summary)')).toEqual([]);
  await page.keyboard.press('Escape');
  await page.locator('.panel-expand').click();
  await expect(page.locator('[data-care-carousel]')).toBeVisible();
  expect(await labelsOnTop('.family-panel')).toEqual([]);
});

test('the fifth 3D layer shows the selected person’s care cards and traces why one is there', async ({ page }) => {
  await page.goto('/#family');
  await page.getByRole('button', { name: 'Layers 3D' }).click();
  const cards = page.locator('.strata-node.care');
  await expect(cards).toHaveCount(6, { timeout:20000 });
  await expect(page.locator('[data-strata-view="4"]')).toHaveText('5 Care');
  await cards.filter({ hasText:'colon' }).first().click();
  await expect(page.locator('.learn-card header')).toContainText('Care advice');
  await expect(page.locator('.learn-card')).toContainText('US Multi-Society Task Force');
  // From the carousel: the window closes, the 3D view opens and the card's explanation shows.
  await page.getByRole('button', { name: 'Directed rule' }).click();
  await page.locator('.panel-expand').click();
  const carousel = page.locator('[data-care-carousel]');
  await expect(carousel).toBeVisible();
  const title = await carousel.locator('.care-card b').textContent();
  await carousel.getByRole('button', { name: /See why in 3D/ }).click();
  await expect(page.locator('.panel-expanded')).toHaveCount(0);
  await expect(page.locator('.strata-node.care').first()).toBeVisible({ timeout:20000 });
  await expect(page.locator('.learn-card h3')).toHaveText(title);
});
