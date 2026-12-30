import type { Server } from 'node:http';
import type {
  CreateExperimentRequest,
  Experiment,
  ExperimentListItem,
} from '@ab-test/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from '../app.js';
import { ServiceError } from '../services/service-error.js';
import type { ExperimentService } from '../services/types.js';

const input: CreateExperimentRequest = {
  key: 'reserve-button-copy',
  name: '예약 버튼 문구',
  hypothesis: '문구를 바꾸면 예약이 늘어난다.',
  trafficRatio: 5000,
  conversionAction: 'reservation_completed',
  targetSampleSize: 1000,
  variants: [
    { key: 'control', name: '기존', isControl: true, weight: 5000 },
    { key: 'treatment', name: '새 문구', isControl: false, weight: 5000 },
  ],
};

const experiment: Experiment = {
  ...input,
  id: 1,
  status: 'DRAFT',
  winnerVariantKey: null,
  createdAt: '2026-12-29T00:00:00.000Z',
  startedAt: null,
  endedAt: null,
};

const listItem: ExperimentListItem = {
  id: 1,
  key: experiment.key,
  name: experiment.name,
  status: 'DRAFT',
  createdAt: experiment.createdAt,
  exposureCount: 3,
};

const createExperiment = vi.fn(async () => experiment);
const experimentService = {
  listExperiments: vi.fn(async () => [listItem]),
  createExperiment,
  getExperiment: vi.fn(async () => experiment),
  updateExperiment: vi.fn(async () => experiment),
  startExperiment: vi.fn(async () => experiment),
  pauseExperiment: vi.fn(async () => experiment),
  completeExperiment: vi.fn(async () => experiment),
} satisfies ExperimentService;
let server: Server | undefined;

const request = async (
  method: string,
  path: string,
  body?: string,
): Promise<Response> => {
  const app = createApp({
    corsOrigins: [],
    checkDatabase: async () => 1,
    experimentService,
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

  return fetch(`http://localhost:${address.port}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body,
  });
};

const postExperiment = (body: string): Promise<Response> => {
  return request('POST', '/experiments', body);
};

afterEach(() => {
  server?.close();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test('만든 실험을 201로 응답한다', async () => {
  const response = await postExperiment(JSON.stringify(input));

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(experiment);
  expect(createExperiment).toHaveBeenCalledWith(input);
});

test('전환 목표와 표본 수, 그룹을 정하지 않은 초안도 만든다', async () => {
  const draft = {
    ...input,
    conversionAction: null,
    targetSampleSize: null,
    variants: [],
  };
  const response = await postExperiment(JSON.stringify(draft));

  expect(response.status).toBe(201);
});

test.each([
  ['key', { key: 'Reserve Button' }],
  ['name', { name: ' ' }],
  ['trafficRatio', { trafficRatio: 10_001 }],
  ['targetSampleSize', { targetSampleSize: 0.5 }],
  ['variants', { variants: [input.variants[0], input.variants[0]] }],
])('%s 형식이 틀리면 400을 응답한다', async (field, change) => {
  const response = await postExperiment(
    JSON.stringify({ ...input, ...change }),
  );
  const { error } = await response.json();

  expect(response.status).toBe(400);
  expect(error.code).toBe('VALIDATION_ERROR');
  expect(error.message).toContain(`${field}: `);
  expect(createExperiment).not.toHaveBeenCalled();
});

test('JSON이 아닌 본문에 400을 응답한다', async () => {
  const response = await postExperiment('{');

  expect(response.status).toBe(400);
});

test('실험 키가 중복되면 409를 응답한다', async () => {
  createExperiment.mockRejectedValueOnce(
    new ServiceError('DUPLICATE_KEY', '이미 사용 중인 실험 키입니다.'),
  );
  const response = await postExperiment(JSON.stringify(input));

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    error: { code: 'DUPLICATE_KEY', message: '이미 사용 중인 실험 키입니다.' },
  });
});

test('예상하지 못한 오류의 내용은 응답에 담지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  createExperiment.mockRejectedValueOnce(new Error('DB 비밀번호 오류'));
  const response = await postExperiment(JSON.stringify(input));

  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('DB 비밀번호');
});

test('목록을 상태와 검색어로 조회한다', async () => {
  const response = await request(
    'GET',
    `/experiments?status=DRAFT&search=${encodeURIComponent('예약')}`,
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ experiments: [listItem] });
  expect(experimentService.listExperiments).toHaveBeenCalledWith({
    status: 'DRAFT',
    search: '예약',
  });
});

test('조건 없이 전체 목록을 조회한다', async () => {
  const response = await request('GET', '/experiments');

  expect(response.status).toBe(200);
  expect(experimentService.listExperiments).toHaveBeenCalledWith({});
});

test('없는 상태로 목록을 조회하면 400을 응답한다', async () => {
  const response = await request('GET', '/experiments?status=UNKNOWN');

  expect(response.status).toBe(400);
  expect(experimentService.listExperiments).not.toHaveBeenCalled();
});

test('실험 하나를 조회한다', async () => {
  const response = await request('GET', '/experiments/1');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(experiment);
  expect(experimentService.getExperiment).toHaveBeenCalledWith(1);
});

test('없는 실험을 조회하면 404를 응답한다', async () => {
  experimentService.getExperiment.mockRejectedValueOnce(
    new ServiceError('NOT_FOUND', '해당하는 실험이 없습니다.'),
  );
  const response = await request('GET', '/experiments/999');

  expect(response.status).toBe(404);
});

test.each(['abc', '0', '1.5', '2147483648'])(
  '실험 id가 %s이면 400을 응답한다',
  async (id) => {
    const response = await request('GET', `/experiments/${id}`);

    expect(response.status).toBe(400);
    expect(experimentService.getExperiment).not.toHaveBeenCalled();
  },
);

test('보낸 항목만 수정한다', async () => {
  const changes = { name: '새 이름', targetSampleSize: null };
  const response = await request(
    'PATCH',
    '/experiments/1',
    JSON.stringify(changes),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(experiment);
  expect(experimentService.updateExperiment).toHaveBeenCalledWith(1, changes);
});

test.each([
  ['key', { key: 'new-key' }],
  ['id', { id: 2 }],
  ['status', { status: 'RUNNING' }],
  ['trafficRatio', { trafficRatio: 0 }],
])('%s 수정 요청이 잘못되면 400을 응답한다', async (field, changes) => {
  const response = await request(
    'PATCH',
    '/experiments/1',
    JSON.stringify(changes),
  );
  const { error } = await response.json();

  expect(response.status).toBe(400);
  expect(error.message).toContain(field);
  expect(experimentService.updateExperiment).not.toHaveBeenCalled();
});

test('시작한 실험을 수정하면 409를 응답한다', async () => {
  experimentService.updateExperiment.mockRejectedValueOnce(
    new ServiceError('FIELD_LOCKED', '시작한 실험은 바꿀 수 없습니다.'),
  );
  const response = await request('PATCH', '/experiments/1', '{"name":"이름"}');
  const { error } = await response.json();

  expect(response.status).toBe(409);
  expect(error.code).toBe('FIELD_LOCKED');
});

test.each([
  ['start', experimentService.startExperiment],
  ['pause', experimentService.pauseExperiment],
])('본문 없이 %s 요청을 처리한다', async (action, serviceFunction) => {
  const response = await request('POST', `/experiments/1/${action}`);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(experiment);
  expect(serviceFunction).toHaveBeenCalledWith(1);
});

test('승리 그룹을 정해 실험을 종료한다', async () => {
  const response = await request(
    'POST',
    '/experiments/1/complete',
    JSON.stringify({ winnerVariantKey: 'treatment' }),
  );

  expect(response.status).toBe(200);
  expect(experimentService.completeExperiment).toHaveBeenCalledWith(
    1,
    'treatment',
  );
});

test.each([undefined, '{}'])(
  '승리 그룹 없이 종료하면 400을 응답한다 (본문: %s)',
  async (body) => {
    const response = await request('POST', '/experiments/1/complete', body);

    expect(response.status).toBe(400);
    expect(experimentService.completeExperiment).not.toHaveBeenCalled();
  },
);
