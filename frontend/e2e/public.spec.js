import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const start = '10000000-0000-4000-8000-000000000001';
const destination = '10000000-0000-4000-8000-000000000007';

async function chooseDestination(page, text) {
  await page.locator('#destination-input').fill(text);
  await page.locator('#autocomplete-list').getByRole('option').first().click();
}

test('QR start and same-floor destination', async ({ page }) => {
  await page.goto(`/?start=${start}`);
  await expect(page.locator('#origin-status')).toContainText('Старт');
  await chooseDestination(page, '101');
  await expect(page.locator('#route-steps')).toContainText('101');
});

test('stairs route, stair-free elevator route and floor step', async ({ page, request }) => {
  const ordinary = await request.get(`/api/route?start=${start}&end=${destination}&accessible=false`);
  expect(ordinary.ok()).toBeTruthy();
  expect((await ordinary.json()).map((node) => node.type)).toContain('stairs');
  const stairFree = await request.get(`/api/route?start=${start}&end=${destination}&accessible=true`);
  expect(stairFree.ok()).toBeTruthy();
  const types = (await stairFree.json()).map((node) => node.type);
  expect(types).toContain('elevator'); expect(types).not.toContain('stairs');
  await page.goto(`/?start=${start}`);
  await chooseDestination(page, '201');
  await expect(page.locator('#route-steps')).toContainText('Лестница');
  await page.getByRole('button', { name: /Показать этаж/ }).click();
  await expect(page.locator('.floor-btn[data-floor="2"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#accessible-toggle').check();
  await expect(page.locator('#route-steps')).toContainText('лифте');
});

test('invalid and missing origin require explicit choice', async ({ page }) => {
  await page.goto('/?start=invalid');
  await expect(page.locator('#origin-status')).toContainText('неизвестную');
  await chooseDestination(page, '101');
  await expect(page.locator('#route-info')).toBeHidden();
  await page.locator('#origin-select').selectOption(start);
  await expect(page.locator('#route-info')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('#origin-select')).toHaveValue('');
});

test('disconnected destination gives a clear error', async ({ page }) => {
  await page.goto(`/?start=${start}`);
  await chooseDestination(page, 'Недоступный');
  await expect(page.locator('#toast-region')).toContainText('Маршрут не найден');
  await expect(page.locator('#route-info')).toBeHidden();
});

test('mobile drawer and keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?start=${start}`);
  await page.getByRole('button', { name: /Открыть меню/ }).click();
  await page.locator('#destination-input').focus();
  await page.keyboard.type('101');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#route-info')).toBeVisible();
});

test('public flow has no critical axe findings', async ({ page }) => {
  await page.goto(`/?start=${start}`);
  await chooseDestination(page, '101');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((item) => item.impact === 'critical')).toEqual([]);
});
