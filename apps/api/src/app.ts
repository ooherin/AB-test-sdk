import type { HealthResponse } from '@ab-test/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import { handleError } from './middlewares/handle-error.js';
import { createAssignmentRouter } from './routers/assignment.js';
import { createExperimentRouter } from './routers/experiment.js';
import type { AssignmentService, ExperimentService } from './services/types.js';

type AppOptions = {
  corsOrigins: string[];
  checkDatabase: () => Promise<unknown>;
  experimentService: ExperimentService;
  assignmentService: AssignmentService;
};

export const createApp = ({
  corsOrigins,
  checkDatabase,
  experimentService,
  assignmentService,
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

  app.use('/experiments', createExperimentRouter(experimentService));
  app.use('/assignments', createAssignmentRouter(assignmentService));
  app.use(handleError);

  return app;
};
