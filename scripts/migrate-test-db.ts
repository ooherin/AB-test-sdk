import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

/** 테스트용 데이터베이스가 없으면 만들고 마이그레이션을 적용한다. */
const migrateTestDb = ({ config }: TestProject): void => {
  execFileSync(
    'pnpm',
    ['--filter', '@ab-test/api', 'exec', 'prisma', 'migrate', 'deploy'],
    { env: { ...process.env, ...config.env }, stdio: 'inherit' },
  );
};

export default migrateTestDb;
