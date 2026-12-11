import { test, expect } from '@playwright/test';

test('on a phone, the details sheet follows a finger dragged on its top and settles at a height', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await phone.newPage();
  await page.goto('/#family');
  const shell = page.locator('.family-shell');
  const person = page.getByRole('tab', { name: 'Person' });
  await expect(shell).toHaveClass(/sheet-half/);
  // A tap on the handle still steps through the heights.
  await page.locator('.sheet-handle').tap();
  await expect(shell).toHaveClass(/sheet-full/);
  // A real finger: Chrome's touch events, so touch-action and pointer capture apply.
  const cdp = await phone.newCDPSession(page);
  const drag = async (locator, distance) => {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 12; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + distance * step / 12 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await drag(page.locator('.sheet-handle'), 640);
  await expect(shell).toHaveClass(/sheet-min/);
  // The tab row drags too, and the drag does not switch tabs.
  await drag(page.getByRole('tab', { name: 'Health' }), -640);
  await expect(shell).toHaveClass(/sheet-full/);
  await expect(person).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-body')).toBeVisible();
  await phone.close();
});
