import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasUsableToken } from '../core/auth-session.js';

const encode = (payload) => globalThis.Buffer.from(JSON.stringify(payload)).toString('base64url');

describe('admin session', () => {
  let token = null;

  beforeEach(() => {
    token = null;
    vi.stubGlobal('sessionStorage', {
      getItem: vi.fn(() => token),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    vi.stubGlobal('atob', (value) => globalThis.Buffer.from(value, 'base64').toString('binary'));
  });

  it('accepts an unexpired base64url JWT', () => {
    token = `header.${encode({ exp: Math.floor(Date.now() / 1000) + 60 })}.signature`;
    expect(hasUsableToken()).toBe(true);
  });

  it('rejects expired and malformed tokens', () => {
    token = `header.${encode({ exp: 1 })}.signature`;
    expect(hasUsableToken()).toBe(false);
    token = 'not-a-jwt';
    expect(hasUsableToken()).toBe(false);
  });
});
