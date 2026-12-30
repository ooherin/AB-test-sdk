import type { Server } from 'node:http';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from './app.js';

const ALLOWED_ORIGIN = 'http://localhost:3100';

let server: Server | undefined;

const requestHealth = async (
  checkDatabase: () => Promise<unknown>,
  origin = ALLOWED_ORIGIN,
): Promise<Response> => {
  const app = createApp({
    corsOrigins: [ALLOWED_ORIGIN],
    checkDatabase,
    experimentService: {
      listExperiments: vi.fn(),
      createExperiment: vi.fn(),
      getExperiment: vi.fn(),
      updateExperiment: vi.fn(),
      startExperiment: vi.fn(),
      pauseExperiment: vi.fn(),
      completeExperiment: vi.fn(),
    },
    assignmentService: { getAssignments: vi.fn() },
  });
  const listening = await new Promise<Server>((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  server = listening;
  const address = listening.address();
  if (address === null || typeof address === 'string') {
    throw new Error('서버의 포트를 확인할 수 없습니다.');
  }

  return fetch(`http://localhost:${address.port}/health`, {
    headers: { origin },
  });
};

afterEach(() => {
  server?.close();
  vi.restoreAllMocks();
});

test('데이터베이스에 연결되면 200을 응답한다', async () => {
  const response = await requestHealth(async () => 1);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', database: 'ok' });
});

test('데이터베이스에 연결할 수 없으면 503을 응답한다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const response = await requestHealth(async () => {
    throw new Error('연결 실패');
  });

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: 'error', database: 'error' });
});

test('허용한 출처에만 CORS 헤더를 보낸다', async () => {
  const allowed = await requestHealth(async () => 1);
  server?.close();
  const blocked = await requestHealth(async () => 1, 'http://evil.example');

  expect(allowed.headers.get('access-control-allow-origin')).toBe(
    ALLOWED_ORIGIN,
  );
  expect(blocked.headers.get('access-control-allow-origin')).toBeNull();
});
