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
    expect(sessionStorage.removeItem).toHaveBeenCalledWith('adminToken');
    expect(window.dispatchEvent).toHaveBeenCalled();
  });

  it('does not drop a new login for a late 401 from an older token', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      sessionStorage.getItem.mockReturnValue('new-token');
      return new Response(null, { status: 401 });
    }));
    await expect(request('/auth/session')).rejects.toBeInstanceOf(ApiError);
    expect(sessionStorage.removeItem).not.toHaveBeenCalled();
    expect(window.dispatchEvent).not.toHaveBeenCalled();
  });

  it('keeps login errors separate from expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));
    await expect(request('/login', { auth: false })).rejects.toBeInstanceOf(ApiError);
    expect(window.dispatchEvent).not.toHaveBeenCalled();
  });
});
