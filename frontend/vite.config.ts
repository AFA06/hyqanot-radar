import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative asset paths: works at / (dev) and at /hyqanot-radar/ (GitHub Pages). Routing is hash-based.
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
