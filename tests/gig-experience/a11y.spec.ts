import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function prepareLightweightViewer(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('rockmundo.gigViewer.reducedMotion', 'true');
    localStorage.setItem('gig-viewer-performance-tier', 'low');
  });
  await page.goto('/admin/gig-viewer-demo');
  // The embedded canvas defaults to 1366 × 768 independently of the browser.
  const device = page.getByLabel('Device preview selector', { exact: true });
  await device.press('Enter');
  await expect(page.getByRole('option', { name: '1366 × 768', exact: true })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('option', { name: '360 × 800', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(device).toHaveText('360 × 800');
}

async function expectNoSeriousOrCritical(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
}

test('admin demo and viewer states have no serious or critical axe findings', async ({ page }) => {
  test.setTimeout(90_000);
  await prepareLightweightViewer(page);
  const previewScroll = page.getByLabel('Scrollable device preview', { exact: true });
  await expect(previewScroll).toHaveAttribute('tabindex', '0');
  await previewScroll.focus();
  await expect(previewScroll).toBeFocused();
  await expectNoSeriousOrCritical(page);
  await page.getByRole('button', { name: 'Launch viewer' }).click();
  await expect(page.getByRole('heading', { name: 'Gig Replay' })).toBeVisible();
  await expectNoSeriousOrCritical(page);
  await page.getByRole('button', { name: 'Skip to next song', exact: true }).click();
  await page.getByRole('button', { name: 'Enable Audio' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expectNoSeriousOrCritical(page);
  await page.getByRole('button', { name: 'Skip to result reveal', exact: true }).click();
  await expectNoSeriousOrCritical(page);
});

test('keyboard-only viewer flow remains operable', async ({ page }) => {
  test.setTimeout(75_000);
  await prepareLightweightViewer(page);
  await page.keyboard.press('Tab');
  await page.getByLabel('Preset selector', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Sold-out club' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Launch viewer' }).focus();
  await page.keyboard.press('Enter');
  const firstSong = page.getByRole('button', { name: 'Skip to next song', exact: true });
  await expect(firstSong).toBeEnabled();
  await firstSong.press('Enter');
  await expect(page.getByRole('button', { name: 'Enable Audio' })).toBeEnabled();
  await page.getByRole('button', { name: 'Enable Audio' }).focus();
  await page.keyboard.press('Enter');
  // Operate the same transport element even when its accessible name changes.
  const transport = page.getByRole('button', { name: /^(Play|Pause|Play again)$/ }).first();
  await expect(transport).toBeEnabled();
  await transport.focus();
  await expect(transport).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(transport).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(transport).toBeFocused();
  for (const name of ['2×', '1×', 'Skip to next song', 'Skip to result reveal']) {
    const button = page.getByRole('button', { name, exact: true }).first();
    await expect(button).toBeVisible();
    if (await button.isEnabled()) {
      await button.focus();
      await expect(button).toBeFocused();
      await page.keyboard.press('Enter');
    }
  }
  const close = page.getByRole('button', { name: 'Close Viewer', exact: true }).first();
  await close.focus();
  await expect(close).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Launch viewer' })).toBeVisible();
  await expect(page.locator(':focus')).toBeVisible();
});
