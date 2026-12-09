import { expect } from '@playwright/test';

// The sections live in the menu drawer.
export async function openSection(page, name) {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator(`.main-nav [data-nav="${name}"]`).click();
}

export async function openTab(page, name) {
  await page.getByRole('tab', { name: new RegExp('^' + name) }).click();
  await expect(page.getByRole('tab', { name: new RegExp('^' + name) })).toHaveAttribute('aria-selected', 'true');
}

export const signalItem = (page, id) => page.locator(`.signal-item[data-signal="${id}"]`);
export const graphPerson = (page, id) => page.locator(`.genealogy [data-action="person"][data-id="${id}"]`);

// Families and people open as drop-downs from the stage toolbar.
export async function openFamilies(page) {
  await page.locator('[data-popover="families"] > summary').click();
  return page.getByRole('group', { name: 'Families', exact: true });
}
export async function openPeople(page) {
  await page.locator('[data-popover="people"] > summary').click();
  return page.getByRole('group', { name: 'People', exact: true });
}
