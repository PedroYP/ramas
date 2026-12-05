import { expect, test } from '@playwright/test';

test('an analyst can switch syndromes, recompute a live graph and restore the archived respiratory report', async ({page}) => {
  await page.goto('/?source=live#territory');
  const archive = page.locator('ramas-release-picker');
  const scenario = page.locator('ramas-community-scenario');
  await expect(page.locator('.storage-status')).toHaveText('Live API report');
  await archive.getByLabel('Syndrome').selectOption('respiratory');
  await archive.getByRole('button', {name:'Open weekly report'}).click();
  await expect(archive.locator('.release-coverage')).toContainText('2026-W46 · Respiratory');
  await expect(page.locator('.person-panel')).toContainText('7 published reports of respiratory');
  await scenario.locator('[name="variant"]').selectOption('new-reporter');
  await scenario.getByRole('button', {name:'Run scenario'}).click();
  await expect(scenario).toContainText('Recomputed by the local API using Relate.');
  await expect(scenario.locator('.scenario-facts strong')).toHaveText(['8','8','1']);
  await expect(page.locator('ramas-geo-atlas .atlas-connection.signal')).toHaveCount(2);
  await page.getByRole('button', {name:'Link removed'}).click();
  await expect(page.locator('ramas-geo-atlas .atlas-connection.signal')).toHaveCount(0);
  await scenario.getByRole('button', {name:'Return to weekly report'}).click();
  await expect(archive.getByLabel('Syndrome')).toHaveValue('respiratory');
  await expect(archive.locator('.release-coverage')).toContainText('2026-W46 · Respiratory');
  await expect(page.locator('.storage-status')).toHaveText('Live API report');
});
