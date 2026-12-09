import { expect, test } from '@playwright/test';

test('an open tab retains its tree and a closed tab releases it for the next visit', async ({page, context}) => {
  await page.goto('/#family');
  await expect(page.getByText('Saved on this device', {exact:true})).toBeVisible();
  const other = await context.newPage();
  await other.goto('/#family');
  await expect(other.getByRole('alert')).toContainText('The family case is open in another tab');
  await page.close();
  await other.getByRole('button', {name:'Try again'}).click();
  await expect(other.getByRole('button', {name:'Review recipients'})).toBeEnabled();
  await other.close();
  const reopened = await context.newPage();
  await reopened.goto('/#family');
  await expect(reopened.getByText('Saved on this device', {exact:true})).toBeVisible();
  await expect(reopened.locator('.genealogy [data-action="person"]')).toHaveCount(12);
});
