import type { Server } from 'node:http';
import type { Assignment } from '@ab-test/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import type { AssignmentService } from '../services/types.js';

const VISITOR_ID = '3f2b8c1e-7a4d-4e9b-8c6f-1d2e3a4b5c6d';

const input = {
  visitorId: VISITOR_ID,
  experimentKeys: ['reserve-button-copy'],
};
const assignments: Assignment[] = [
  { experimentKey: 'reserve-button-copy', variantKey: 'treatment' },
];

const assignmentService = {
  getAssignments: vi.fn(async () => assignments),
} satisfies AssignmentService;
let server: Server | undefined;

const postAssignments = async (body: unknown): Promise<Response> => {
  const app = createApp({
    corsOrigins: [],
    checkDatabase: async () => 1,
    experimentService: {
      listExperiments: vi.fn(),
      createExperiment: vi.fn(),
      getExperiment: vi.fn(),
      updateExperiment: vi.fn(),
      startExperiment: vi.fn(),
      pauseExperiment: vi.fn(),
      completeExperiment: vi.fn(),
    },
    assignmentService,
  });
  const listening = await new Promise<Server>((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  server = listening;
  const address = listening.address();
  if (address === null || typeof address === 'string') {
    throw new Error('서버의 포트를 확인할 수 없습니다.');
  }

  return fetch(`http://localhost:${address.port}/assignments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
};

afterEach(() => {
  server?.close();
  vi.clearAllMocks();
});

test('배정한 그룹을 응답한다', async () => {
  const response = await postAssignments(input);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ assignments });
  expect(assignmentService.getAssignments).toHaveBeenCalledWith(input);
});

test('방문자 ID를 소문자로 맞춘다', async () => {
  await postAssignments({ ...input, visitorId: VISITOR_ID.toUpperCase() });

  expect(assignmentService.getAssignments).toHaveBeenCalledWith(input);
});

test.each([
  ['visitorId', { visitorId: 'visitor-1' }],
  ['experimentKeys', { experimentKeys: [] }],
  ['experimentKeys', { experimentKeys: Array(51).fill('a') }],
  ['experimentKeys.0', { experimentKeys: ['Reserve Button'] }],
])('%s 형식이 틀리면 400을 응답한다', async (field, change) => {
  const response = await postAssignments({ ...input, ...change });
  const { error } = await response.json();

  expect(response.status).toBe(400);
  expect(error.message).toContain(`${field}: `);
  expect(assignmentService.getAssignments).not.toHaveBeenCalled();
});
