import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Usage: bun scripts/capture-floors.js <url> <output-directory>');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
for (const floor of [1, 2, 3]) {
  await page.locator(`.floor-btn[data-floor="${floor}"]`).click();
  await page.locator('#floor-image').evaluate(async (image) => {
    if (!image.complete) await new Promise((resolve) => image.addEventListener('load', resolve, { once: true }));
  });
  await page.waitForTimeout(300);
  await page.locator('#floor-image').screenshot({ path: join(output, `stage${floor}.png`) });
}
await browser.close();
