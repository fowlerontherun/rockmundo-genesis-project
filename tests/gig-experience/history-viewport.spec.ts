import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cn } from '../../src/lib/utils';

// Exercise the production stylesheet without requiring a signed-in band or saved gig.
function classes(path: string, pattern: RegExp) {
  const match = readFileSync(path, 'utf8').match(pattern);
  if (!match) throw new Error(`Update the stage layout fixture for ${path}`);
  return match[1];
}

const defaults = classes('src/components/ui/dialog.tsx', /DialogPrimitive\.Content\s+ref=\{ref\}\s+className=\{cn\(\s*"([^"]+)"/);
const history = classes('src/components/band/GigHistoryTab.tsx', /<DialogContent className="([^"]+)">\s*<DialogHeader[^>]*>\s*<DialogTitle>3D Stage View/);
const player = classes('src/features/gig-experience/viewer/GigViewerShell.tsx', /className="(fixed inset-0 z-\[100\][^"]+)"/);

test('history replay covers the viewport on opening and after rotation', async ({ page }) => {
  await page.route('**/*', route => route.request().resourceType() === 'script'
    ? route.abort() : route.continue());
  await page.goto('/');
  await page.evaluate(([outer, inner]) => {
    const dialog = document.createElement('div');
    dialog.dataset.state = 'open';
    dialog.className = outer;
    const stage = document.createElement('div');
    stage.className = inner;
    dialog.append(stage);
    document.body.replaceChildren(dialog);
  }, [cn(defaults, history), player]);

  async function checkLayout() {
    const dialog = page.locator('body > div[data-state="open"]');
    await expect(dialog).toHaveCSS('animation-name', 'none');
    await expect(dialog).toHaveCSS('transform', 'none');
    await expect(dialog).toHaveCSS('max-height', 'none');
    const viewport = await page.evaluate(() => ({ x: 0, y: 0, width: innerWidth, height: innerHeight }));
    for (const element of [dialog, dialog.locator('div')]) {
      await expect.poll(() => element.boundingBox()).toEqual(viewport);
    }
    expect(await dialog.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  }

  await checkLayout();
  // The release workflow runs only the desktop Chromium project.
  for (const [width, height] of [[320, 740], [740, 320], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await checkLayout();
  }
});
