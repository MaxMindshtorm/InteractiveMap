import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(() => {
  return {
    server: {
      host: '0.0.0.0',
      port: process.env.VITE_PORT ? Number(process.env.VITE_PORT) : undefined,
      proxy: process.env.VITE_API_PROXY ? { '/api': process.env.VITE_API_PROXY } : undefined,
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(rootDir, 'index.html'),
          admin: resolve(rootDir, 'admin.html'),
        },
      },
    },
    test: { include: ['src/**/*.test.js'] },
  };
});
