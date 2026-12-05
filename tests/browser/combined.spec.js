import {expect, test} from '@playwright/test';

test('a single app address opens a live publication and reopens the packaged report offline', async ({page, context}) => {
  await page.goto('http://127.0.0.1:8799/#territory');
  await expect(page.getByText('Live API report', {exact:true})).toBeVisible();
  await page.getByRole('button', {name:'Run scenario'}).click();
  await expect(page.getByText('Recomputed by the local API using Relate.', {exact:false})).toBeVisible();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Bundled report', {exact:true})).toBeVisible();
  await expect(page.getByRole('button', {name:'Central Market', exact:false}).first()).toBeVisible();
});
