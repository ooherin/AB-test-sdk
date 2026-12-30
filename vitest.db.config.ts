import { defineConfig } from 'vitest/config';

/** 테스트가 데이터를 지우므로 개발용 ab_test와 다른 데이터베이스를 쓴다. */
const DATABASE_URL = 'postgresql://ab_test:ab_test@localhost:5433/ab_test_test';

export default defineConfig({
  test: {
    include: ['apps/api/src/**/*.db.test.ts'],
    globalSetup: 'scripts/migrate-test-db.ts',
    fileParallelism: false,
    env: { DATABASE_URL, PORT: '4100', CORS_ORIGINS: 'http://localhost:3100' },
  },
});
