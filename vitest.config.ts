import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      '{apps,packages}/*/src/**/*.test.{ts,tsx}',
      'scripts/**/*.test.ts',
    ],
    exclude: [...configDefaults.exclude, '**/*.db.test.ts'],
  },
});
