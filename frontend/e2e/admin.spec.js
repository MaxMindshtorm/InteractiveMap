import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createHmac } from 'node:crypto';

const start = '10000000-0000-4000-8000-000000000001';
const cabinet = '10000000-0000-4000-8000-000000000002';

async function login(page) {
  await page.goto('/admin');
  await page.locator('#login-password').fill(process.env.E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.locator('#auth-overlay')).toBeHidden();
}

test('admin login, logout and critical accessibility', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.locator('#login-password')).toBeFocused();
  let results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((item) => item.impact === 'critical')).toEqual([]);
  await page.locator('#login-password').fill(process.env.E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.locator('#auth-overlay')).toBeHidden();
  results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((item) => item.impact === 'critical')).toEqual([]);
  await page.locator('#sidebar-toggle').click();
  await expect(page.locator('#app-sidebar')).toHaveCSS('margin-left', '-360px');
  await page.locator('#sidebar-toggle').click();
  await expect(page.locator('#app-sidebar')).toHaveCSS('margin-left', '0px');
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.locator('#auth-overlay')).toBeVisible();
});

test('mobile admin drawer keeps tools reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await expect(page.locator('#app-sidebar')).toBeVisible();
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#sidebar-toggle').click();
  await expect(page.locator('#app-sidebar')).toHaveAttribute('aria-hidden', 'true');
  await page.locator('#sidebar-toggle').click();
  await expect(page.locator('#app-sidebar')).toBeVisible();
  await expect(page.locator('#tab-btn-graph')).toBeFocused();
});

test('admin form creates, edits, moves and deletes a node', async ({ page }) => {
  await login(page);
  await page.locator('#btn-add-node-form').click();
  await page.locator('#new-node-name').fill('E2E точка');
  await page.locator('#new-node-x').fill('25');
  await page.locator('#new-node-y').fill('35');
  await page.locator('#new-node-form button[type="submit"]').click();
  await expect(page.locator('#admin-node-list')).toContainText('E2E точка');
  await page.locator('#admin-node-list').getByRole('button', { name: /E2E точка/ }).click();
  await page.locator('#node-name').fill('E2E обновлено');
  await page.locator('#node-x').fill('45');
  await page.locator('#node-y').fill('55');
  await page.locator('#node-form button[type="submit"]').click();
  await expect(page.locator('#admin-node-list')).toContainText('E2E обновлено');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#btn-delete').click();
  await expect(page.locator('#admin-node-list')).not.toContainText('E2E обновлено');
});

test('edge API rejects invalid graph and supports closure', async ({ page, request }) => {
  await login(page);
  const token = await page.evaluate(() => sessionStorage.getItem('adminToken'));
  const headers = { Authorization: `Bearer ${token}` };
  const invalidNode = await request.post('/api/nodes', { headers, data: { floorId: 1, name: 'Invalid', type: 'cabinet', x: -2, y: 10 } });
  expect(invalidNode.status()).toBe(400);
  const body = { nodeAId: start, nodeBId: cabinet, weight: 1, kind: 'walk' };
  const reverse = await request.post('/api/edges', { headers, data: { ...body, nodeAId: cabinet, nodeBId: start } });
  expect(reverse.status()).toBe(409);
  const self = await request.post('/api/edges', { headers, data: { ...body, nodeBId: start } });
  expect(self.status()).toBe(400);
  const negative = await request.post('/api/edges', { headers, data: { ...body, weight: -1 } });
  expect(negative.status()).toBe(400);
  const created = await request.post('/api/nodes', { headers, data: { floorId: 1, name: 'E2E связь', type: 'turn', x: 60, y: 60 } });
  expect(created.status()).toBe(201);
  const node = await created.json();
  try {
    const edgeResult = await request.post('/api/edges', { headers, data: { ...body, nodeBId: node.id } });
    expect(edgeResult.status()).toBe(201);
    const edge = await edgeResult.json();
    const updated = await request.put(`/api/edges/${edge.id}`, { headers, data: { weight: 3, isActive: false } });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).isActive).toBe(false);
    expect((await request.delete(`/api/edges/${edge.id}`, { headers })).status()).toBe(204);
  } finally {
    await request.delete(`/api/nodes/${node.id}`, { headers });
  }
});

test('QR exists for a node and absent node is 404', async ({ page, request }) => {
  await login(page);
  const good = await request.get(`/api/nodes/${start}/qr`);
  expect(good.status()).toBe(200);
  expect(good.headers()['content-disposition']).toContain('map-start-');
  const missing = await request.get('/api/nodes/ffffffff-ffff-4fff-8fff-ffffffffffff/qr');
  expect(missing.status()).toBe(404);
});

test('expired token is rejected and login remains available', async ({ page, request }) => {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iss: 'interactive-map', aud: 'interactive-map-admin', sub: '1', role: 'admin', ver: 1, iat: now - 7200, exp: now - 3600 })}`;
  const token = `${unsigned}.${createHmac('sha256', process.env.E2E_JWT_SECRET).update(unsigned).digest('base64url')}`;
  expect((await request.get('/api/auth/session', { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
  await page.addInitScript((expired) => sessionStorage.setItem('adminToken', expired), token);
  await page.goto('/admin');
  await expect(page.locator('#auth-overlay')).toBeVisible();
  await page.locator('#login-password').fill(process.env.E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.locator('#auth-overlay')).toBeHidden();
});

test('edge form creates, edits and deletes a same-floor connection', async ({ page, request }) => {
  await login(page);
  const token = await page.evaluate(() => sessionStorage.getItem('adminToken'));
  const headers = { Authorization: `Bearer ${token}` };
  const response = await request.post('/api/nodes', { headers, data: { floorId: 1, name: 'E2E коридор', type: 'turn', x: 65, y: 35 } });
  expect(response.status()).toBe(201);
  const node = await response.json();
  try {
    await page.reload();
    await expect(page.locator('#auth-overlay')).toBeHidden();
    await page.locator('#edge-start').selectOption(start);
    await page.locator('#edge-target-floor').selectOption('1');
    await page.locator('#edge-end').selectOption(node.id);
    await page.locator('#edge-weight').fill('2');
    await page.locator('#edge-form button[type="submit"]').click();
    await expect(page.locator('#admin-edge-list')).toContainText('E2E коридор');
    await page.locator('#admin-edge-list').getByRole('button', { name: /E2E коридор/ }).click();
    await page.locator('#edge-weight').fill('4');
    await page.locator('#edge-active').uncheck();
    await page.locator('#edge-form button[type="submit"]').click();
    await expect(page.locator('#admin-edge-list')).toContainText('вес 4 · закрыта');
    await page.locator('#admin-edge-list').getByRole('button', { name: /E2E коридор/ }).click();
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#edge-delete').click();
    await expect(page.locator('#admin-edge-list')).not.toContainText('E2E коридор');
  } finally {
    await request.delete(`/api/nodes/${node.id}`, { headers });
  }
});

test('edge form creates stair and elevator portals across floors', async ({ page, request }) => {
  await login(page);
  const token = await page.evaluate(() => sessionStorage.getItem('adminToken'));
  const headers = { Authorization: `Bearer ${token}` };
  const created = [];
  try {
    for (const kind of ['stairs', 'elevator']) {
      const pair = [];
      for (const floorId of [1, 2]) {
        const response = await request.post('/api/nodes', { headers, data: { floorId, name: `E2E ${kind} ${floorId}`, type: kind, x: 70, y: 40 } });
        expect(response.status()).toBe(201);
        const node = await response.json();
        created.push(node.id); pair.push(node.id);
      }
      await page.reload();
      await expect(page.locator('#auth-overlay')).toBeHidden();
      await page.locator('#edge-start').selectOption(pair[0]);
      await page.locator('#edge-target-floor').selectOption('2');
      await page.locator('#edge-end').selectOption(pair[1]);
      await page.locator('#edge-weight').fill('3');
      page.once('dialog', (dialog) => dialog.accept());
      await page.locator('#edge-form button[type="submit"]').click();
      await expect(page.locator('#admin-edge-list')).toContainText(`E2E ${kind}`);
      await page.locator('#admin-edge-list').getByRole('button', { name: new RegExp(`E2E ${kind}`) }).click();
      page.once('dialog', (dialog) => dialog.accept());
      await page.locator('#edge-delete').click();
      await expect(page.locator('#admin-edge-list')).not.toContainText(`E2E ${kind}`);
    }
  } finally {
    for (const id of created) await request.delete(`/api/nodes/${id}`, { headers });
  }
});

test('wrong password and login rate limit', async ({ request }) => {
  let blocked = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await request.post('/api/login', { data: { password: 'incorrect-password' } });
    expect([401, 429]).toContain(response.status());
    if (response.status() === 429) { blocked = true; break; }
  }
  expect(blocked).toBe(true);
});
