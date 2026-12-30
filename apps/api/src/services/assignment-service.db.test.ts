import { randomUUID } from 'node:crypto';
import type { Experiment } from '@ab-test/shared';
import { afterAll, beforeEach, expect, test } from 'vitest';
import { prisma } from '../prisma.js';
import { assignmentService } from './assignment-service.js';
import { experimentService } from './experiment-service.js';

const createDraft = (
  key: string,
  trafficRatio = 10_000,
): Promise<Experiment> => {
  return experimentService.createExperiment({
    key,
    name: key,
    hypothesis: '',
    trafficRatio,
    conversionAction: 'reservation_completed',
    targetSampleSize: 1000,
    variants: [
      { key: 'control', name: '기존', isControl: true, weight: 5000 },
      { key: 'treatment', name: '새 문구', isControl: false, weight: 5000 },
    ],
  });
};

const createRunning = async (
  key: string,
  trafficRatio?: number,
): Promise<Experiment> => {
  const { id } = await createDraft(key, trafficRatio);

  return experimentService.startExperiment(id);
};

const getVariantKey = async (
  visitorId: string,
  experimentKey: string,
): Promise<string | null | undefined> => {
  const [assignment] = await assignmentService.getAssignments({
    visitorId,
    experimentKeys: [experimentKey],
  });

  return assignment?.variantKey;
};

beforeEach(async () => {
  await prisma.assignment.deleteMany();
  await prisma.experiment.updateMany({ data: { winnerVariantId: null } });
  await prisma.variant.deleteMany();
  await prisma.experiment.deleteMany();
});

afterAll(() => prisma.$disconnect());

test('실행 중인 실험의 그룹을 정해 저장한다', async () => {
  await createRunning('running');
  const visitorId = randomUUID();
  const variantKey = await getVariantKey(visitorId, 'running');
  const rows = await prisma.assignment.findMany({ include: { variant: true } });

  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ visitorId, variant: { key: variantKey } });
});

test('동시에 여러 번 요청해도 같은 그룹을 주고 한 번만 저장한다', async () => {
  await createRunning('running');
  const visitorId = randomUUID();
  const variantKeys = await Promise.all(
    Array.from({ length: 20 }, () => getVariantKey(visitorId, 'running')),
  );

  expect(new Set(variantKeys).size).toBe(1);
  expect(variantKeys[0]).toBeTypeOf('string');
  expect(await prisma.assignment.count()).toBe(1);
});

test('이미 저장된 그룹이 있으면 계산하지 않고 그대로 준다', async () => {
  const { id } = await createRunning('running');
  const visitorId = randomUUID();
  const variantKey = await getVariantKey(visitorId, 'running');
  const otherVariant = await prisma.variant.findFirstOrThrow({
    where: { experimentId: id, key: { not: variantKey ?? undefined } },
  });
  await prisma.assignment.updateMany({ data: { variantId: otherVariant.id } });

  expect(await getVariantKey(visitorId, 'running')).toBe(otherVariant.key);
});

test('참여하지 않는 방문자에게 null을 주고 저장하지 않는다', async () => {
  await createRunning('small-traffic', 1);
  // 1만분의 1에 드는 방문자를 피하려고 ID를 고정한다
  const visitorId = '3f2b8c1e-7a4d-4e9b-8c6f-1d2e3a4b5c6d';

  expect(await getVariantKey(visitorId, 'small-traffic')).toBeNull();
  expect(await prisma.assignment.count()).toBe(0);
});

test('중단한 동안 null을 주고, 다시 시작하면 원래 그룹을 준다', async () => {
  const { id } = await createRunning('paused');
  const visitorId = randomUUID();
  const variantKey = await getVariantKey(visitorId, 'paused');

  await experimentService.pauseExperiment(id);
  expect(await getVariantKey(visitorId, 'paused')).toBeNull();

  await experimentService.startExperiment(id);
  expect(await getVariantKey(visitorId, 'paused')).toBe(variantKey);
});

test('종료한 실험은 모두에게 승리 그룹을 주고 저장하지 않는다', async () => {
  const { id } = await createRunning('ended');
  await experimentService.completeExperiment(id, 'treatment');
  const variantKeys = await Promise.all(
    Array.from({ length: 10 }, () => getVariantKey(randomUUID(), 'ended')),
  );

  expect(new Set(variantKeys)).toEqual(new Set(['treatment']));
  expect(await prisma.assignment.count()).toBe(0);
});

test('요청한 순서대로 응답하고, 초안과 없는 실험에는 null을 준다', async () => {
  await createDraft('draft');
  await createRunning('running');
  const assignments = await assignmentService.getAssignments({
    visitorId: randomUUID(),
    experimentKeys: ['unknown', 'running', 'draft'],
  });

  expect(assignments).toEqual([
    { experimentKey: 'unknown', variantKey: null },
    { experimentKey: 'running', variantKey: expect.any(String) },
    { experimentKey: 'draft', variantKey: null },
  ]);
});
