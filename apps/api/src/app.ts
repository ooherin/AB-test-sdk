import type { HealthResponse } from '@ab-test/shared';
import cors from 'cors';
import express, { type Express } from 'express';

type AppOptions = {
  corsOrigins: string[];
  checkDatabase: () => Promise<unknown>;
};

export const createApp = ({
  corsOrigins,
  checkDatabase,
}: AppOptions): Express => {
  const app = express();

  app.use(cors({ origin: corsOrigins }));
  app.use(express.json());

  app.get('/health', async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ status: 'ok', database: 'ok' } satisfies HealthResponse);
    } catch (error) {
      console.error('데이터베이스 연결 확인 실패', error);
      res
        .status(503)
        .json({ status: 'error', database: 'error' } satisfies HealthResponse);
    }
  });

  return app;
};
