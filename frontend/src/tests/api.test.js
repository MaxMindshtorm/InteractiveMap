import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../core/api.js';
import { ApiError } from '../core/errors.js';

describe('api request', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', { getItem: vi.fn(() => 'token'), setItem: vi.fn(), removeItem: vi.fn() });
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  });

  it('returns JSON for successful requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })));
    await expect(request('/nodes', { auth: false })).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith('/api/nodes', expect.objectContaining({ headers: expect.any(Headers) }));
  });

  it('throws ApiError and announces an expired session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'expired' }), { status: 401, headers: { 'content-type': 'application/json' } })));
    await expect(request('/nodes', { method: 'POST', body: '{}', auth: true })).rejects.toBeInstanceOf(ApiError);
    expect(window.dispatchEvent).toHaveBeenCalled();
  });
});
