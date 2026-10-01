import { describe, expect, it } from 'vitest';
import createConfig from '../../vite.config.js';

describe('Vite configuration', () => {
  it('uses the Compose proxy target from the process environment', () => {
    const previous = globalThis.process.env.VITE_API_PROXY;
    globalThis.process.env.VITE_API_PROXY = 'http://backend:8080';
    try {
      const config = createConfig({ mode: 'development' });
      expect(config.server.proxy['/api']).toBe('http://backend:8080');
    } finally {
      if (previous === undefined) delete globalThis.process.env.VITE_API_PROXY;
      else globalThis.process.env.VITE_API_PROXY = previous;
    }
  });
});
