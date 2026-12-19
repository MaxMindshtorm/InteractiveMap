import { expect, it, vi } from 'vitest';
import { clearToken, getToken, setToken } from '../core/auth-session.js';

it('stores and clears the token in the current tab', () => {
  const values = new Map();
  vi.stubGlobal('sessionStorage', {
    setItem: (key, value) => values.set(key, value),
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
  });
  setToken('test-token');
  expect(getToken()).toBe('test-token');
  clearToken();
  expect(values.has('adminToken')).toBe(false);
  expect(getToken()).toBeNull();
});
