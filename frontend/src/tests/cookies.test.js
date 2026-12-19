import { expect, it, vi } from 'vitest';
import { clearDestinationCookie, getDestinationCookie, setDestinationCookie } from '../utils/cookies.js';

it.each(['https:', 'http:'])('writes and removes a destination over %s', (protocol) => {
  vi.stubGlobal('window', { location: { protocol } });
  vi.stubGlobal('document', { cookie: '' });
  setDestinationCookie('a b');
  expect(getDestinationCookie()).toBe('a b');
  expect(document.cookie).toContain('max-age=14400; path=/; SameSite=Lax');
  expect(document.cookie.includes('; Secure')).toBe(protocol === 'https:');
  clearDestinationCookie();
  expect(document.cookie).toContain('max-age=0');
  expect(document.cookie.includes('; Secure')).toBe(protocol === 'https:');
});
