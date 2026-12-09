import { expect, test } from '@playwright/test';
import { graphPerson, openFamilies, openSection, openTab } from './helpers.js';

test('the menu drawer switches sections and a family doctor keeps patients in separate trees', async ({ page }) => {
  await page.goto('/#family');
  await page.getByRole('button', { name: 'Open menu' }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer.locator('.main-nav [aria-current="page"]')).toHaveAttribute('data-nav', 'family');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await openSection(page, 'visit');
  await expect(page.locator('#section-title')).toHaveText('Clinical visit');
  await openSection(page, 'family');

  let families = await openFamilies(page);
  // A click anywhere else closes the drop-down.
  const canvas = await page.locator('.stage-canvas').boundingBox();
  await page.mouse.click(canvas.x + canvas.width - 30, canvas.y + canvas.height - 30);
  await expect(families).toBeHidden();
  families = await openFamilies(page);
  await families.getByRole('button', { name: 'New family tree' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Family name').fill('The Quispe family');
  await modal.getByLabel('Whose tree is this?').selectOption('clinician');
  await modal.getByLabel('Fictional name').fill('Inés');
  await modal.getByLabel('Year of birth').fill('1968');
  await modal.getByRole('button', { name: 'Create tree' }).click();
  await expect(page.locator('#person-heading')).toHaveText('Inés');
  await expect(page.locator('.genealogy .person-node')).toHaveCount(1);
  families = await openFamilies(page);
  await expect(families.getByRole('heading', { name: 'Patients' })).toBeVisible();
  await expect(families.getByRole('button', { name: /The Quispe family/ })).toHaveAttribute('aria-current', 'true');
  await families.getByRole('button', { name: /Rosa’s family/ }).click();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(12);
  families = await openFamilies(page);
  await families.getByRole('button', { name: /The Quispe family/ }).click();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(1);
});

test('the example can be edited from a person’s menu: a sibling, a searched condition and a new link', async ({ page }) => {
  await page.goto('/#family');
  await graphPerson(page, 'mia').click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Actions for Mía' });
  await menu.getByRole('menuitem', { name: 'Brother or sister' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('combobox', { name: 'Relationship', exact: true })).toHaveValue('sibling');
  await modal.getByLabel('Fictional name').fill('Leo');
  await modal.getByLabel('Year of birth').fill('2008');
  await modal.getByRole('button', { name: 'Add relative' }).click();
  await expect(page.locator('#person-heading')).toHaveText('Leo');
  await expect(page.locator('.person-identity')).toContainText('Rosa’s child');
  const leo = await page.locator('.genealogy .person-node.picked').getAttribute('data-id');
  await expect(page.locator(`.genealogy .edge[data-child="${leo}"]`)).toHaveCount(2);

  // A typo still finds the condition through Relate's full-text index; Enter picks the best match.
  await openTab(page, 'Health');
  await page.getByRole('button', { name: 'Add a health condition' }).click();
  await modal.getByLabel('Search conditions').fill('colon cansr');
  await expect(modal.locator('.condition-chip.best')).toContainText('Colorectal cancer');
  await modal.getByLabel('Search conditions').press('Enter');
  await expect(modal.getByRole('radio', { name: 'Colorectal cancer' })).toBeChecked();
  await modal.getByLabel('Age unknown').check();
  await modal.getByRole('button', { name: 'Save condition' }).click();
  await expect(page.locator('.history-list')).toContainText('Colorectal cancer');
  await expect(page.locator('.history-list')).toContainText('Age at onset unknown');

  // Connect mode: a dashed line follows the pointer until the other person is chosen.
  await graphPerson(page, leo).click({ button: 'right' });
  await page.getByRole('menu', { name: 'Actions for Leo' }).getByRole('menuitem', { name: 'Leo is their partner…' }).click();
  await expect(page.locator('.connect-bar')).toContainText('Click Leo’s partner.');
  const partners = await page.locator('.genealogy .partner-line').count();
  await graphPerson(page, 'sofia').click();
  await expect(page.locator('.connect-bar')).toBeHidden();
  await expect(page.locator('.genealogy .partner-line')).toHaveCount(partners + 1);

  await page.getByRole('button', { name: 'Reset case' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset case' }).click();
  await expect(page.locator('.genealogy .person-node')).toHaveCount(12);
});

test('a guided tour walks through the graph and can be skipped at any step', async ({ page }) => {
  await page.goto('/#family');
  await expect(page.locator('.genealogy .person-node')).toHaveCount(12);
  // Tours never start on their own under automation.
  await expect(page.locator('.tour')).toBeHidden();
  await page.getByRole('button', { name: 'Start the guided tour' }).click();
  const tour = page.getByRole('dialog', { name: 'Your family as a graph' });
  await expect(tour).toBeVisible();
  await expect(tour).toContainText('1 of 6');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'What the symbols mean' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip tour' }).click();
  await expect(page.locator('.tour')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Start the guided tour' })).toBeFocused();
});
