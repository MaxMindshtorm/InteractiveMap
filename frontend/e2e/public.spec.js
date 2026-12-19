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

test('public map loads only the directory and resolves the route by ID', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) requests.push(url.pathname);
  });
  const directory = page.waitForResponse((response) => response.url().endsWith('/api/map'));
  await page.goto(`/?start=${start}`);
  const data = await (await directory).json();
  expect(data).not.toHaveProperty('edges');
  expect(data.nodes.find((node) => node.id === start)).not.toHaveProperty('createdAt');
  const route = page.waitForResponse((response) => response.url().includes('/api/route?'));
  await page.locator('#directory-list').getByRole('button', { name: /101/ }).click();
  const { ids, totalWeight } = await (await route).json();
  expect(totalWeight).toBe(1);
  expect(ids).toEqual([start, '10000000-0000-4000-8000-000000000002']);
  await expect(page.locator('#route-steps')).toContainText('101');
  expect(requests).toEqual(['/api/map', '/api/route']);
  await page.locator('#clear-destination').click();
  await expect(page.locator('#route-info')).toBeHidden();
  await expect(page.locator('#origin-select')).toHaveValue(start);
  await expect(page.locator('#lines-layer line')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#directory-list')).toBeVisible();
  await expect(page.locator('#destination-input')).toHaveValue('');
});

test('phone zoom controls sit at the right center in either orientation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.floor-btn').first()).toBeVisible();
  for (const [width, height] of [[390, 844], [844, 390], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator('.zoom-controls').boundingBox();
    expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(1);
    expect(width - box.x - box.width).toBeLessThanOrEqual(20);
    await page.locator('[data-zoom="in"]').click();
    await expect(page.locator('#map-wrapper')).toHaveCSS('transform', /matrix\(1\.2,/);
    await page.locator('[data-zoom="reset"]').click();
    await expect(page.locator('#map-wrapper')).toHaveCSS('transform', /matrix\(1,/);
  }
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
  await expect(page.locator('#route-weight')).toContainText('Сумма весов — 3');
  await page.getByRole('button', { name: /Показать этаж/ }).click();
  await expect(page.locator('.floor-btn[data-floor="2"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#accessible-toggle').check();
  await expect(page.locator('#route-steps')).toContainText('лифте');
  await expect(page.locator('#route-weight')).toContainText('Сумма весов — 6');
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
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#destination-input').fill('Тестов');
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

test('same endpoints finish locally and do not request a route', async ({ page }) => {
  const requests = [];
  page.on('request', (req) => { if (req.url().includes('/api/route?')) requests.push(req.url()); });
  await page.goto(`/?start=${start}`);
  await chooseDestination(page, 'Старт');
  await expect(page.locator('#route-steps li')).toHaveCount(1);
  await expect(page.locator('#route-steps')).toContainText('Вы уже здесь');
  await expect(page.locator('#route-weight')).toContainText('Сумма весов — 0');
  expect(requests).toEqual([]);
});

test('stairs endpoints are distinguished from disconnected destinations', async ({ page, request }) => {
  const stairs = '10000000-0000-4000-8000-000000000003';
  const response = await request.get(`/api/route?start=${start}&end=${stairs}&accessible=true`);
  expect(response.status()).toBe(422);
  expect((await response.json()).error).toContain('на лестнице');
  const ids = await request.get(`/api/route?start=${start}&end=${stairs}&format=ids`);
  expect(await ids.json()).toEqual([start, stairs]);
  await page.goto(`/?start=${stairs}`);
  await page.locator('#accessible-toggle').check();
  await chooseDestination(page, '201');
  await expect(page.locator('#toast-region')).toContainText('на лестнице');
  await expect(page.locator('#route-info')).toBeHidden();
});
