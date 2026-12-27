import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
    globalSetup: ['./server/tests/vitest-global-setup.ts'],
    setupFiles: ['./server/tests/vitest-setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
});
