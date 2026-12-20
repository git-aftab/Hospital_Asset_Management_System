import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
    clearMocks: true,
    setupFiles: ['./src/tests/setup.js'],
  },
});
