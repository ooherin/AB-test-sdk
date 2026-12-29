import type {
  CreateExperimentRequest,
  Experiment,
  ExperimentListItem,
  ExperimentListQuery,
  UpdateExperimentRequest,
} from '@ab-test/shared';
import { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../prisma.js';
import { experimentInclude, toExperiment } from './experiment.js';
import { ServiceError } from './service-error.js';
import type { ExperimentService } from './types.js';

const TOTAL_WEIGHT = 10_000;

const hasPrismaErrorCode = (error: unknown, code: string): boolean => {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
};

const listExperiments = async ({
  status,
  search,
}: ExperimentListQuery): Promise<ExperimentListItem[]> => {
  const rows = await prisma.experiment.findMany({
    where: {
      status,
      OR: search
        ? [
            { name: { contains: search, mode: 'insensitive' } },
            { key: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    },
    include: {
      _count: {
        select: { assignments: { where: { exposedAt: { not: null } } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map(({ id, key, name, status, createdAt, _count }) => ({
    id,
    key,
    name,
    status,
    createdAt: createdAt.toISOString(),
    exposureCount: _count.assignments,
  }));
};

const createExperiment = async (
  input: CreateExperimentRequest,
): Promise<Experiment> => {
  try {
    const row = await prisma.experiment.create({
      data: { ...input, variants: { create: input.variants } },
      include: experimentInclude,
    });

    return toExperiment(row);
  } catch (error) {
    if (!hasPrismaErrorCode(error, 'P2002')) throw error;

    throw new ServiceError('DUPLICATE_KEY', '이미 사용 중인 실험 키입니다.');
  }
};

const getExperiment = async (id: number): Promise<Experiment> => {
  const row = await prisma.experiment.findUnique({
    where: { id },
    include: experimentInclude,
  });

  if (!row) {
    throw new ServiceError('NOT_FOUND', '해당하는 실험이 없습니다.');
  }

  return toExperiment(row);
};

/* 조회했을 때의 상태와 같을 때만 저장한다. 그사이 바뀌었으면 P2025 오류가 난다.*/
const saveExperiment = async (
  { id, status }: Experiment,
  data: Prisma.ExperimentUpdateInput,
): Promise<Experiment> => {
  try {
    const row = await prisma.experiment.update({
      where: { id, status },
      data,
      include: experimentInclude,
    });

    return toExperiment(row);
  } catch (error) {
    if (!hasPrismaErrorCode(error, 'P2025')) throw error;

    throw new ServiceError(
      'INVALID_TRANSITION',
      '그사이 실험 상태가 바뀌었습니다. 다시 시도해 주세요.',
    );
  }
};

const updateExperiment = async (
  id: number,
  { variants, ...changes }: UpdateExperimentRequest,
): Promise<Experiment> => {
  const experiment = await getExperiment(id);

  if (experiment.status !== 'DRAFT') {
    throw new ServiceError('FIELD_LOCKED', '시작한 실험은 바꿀 수 없습니다.');
  }

  return saveExperiment(experiment, {
    ...changes,
    variants: variants && { deleteMany: {}, create: variants },
  });
};

const checkReadyToStart = ({
  conversionAction,
  targetSampleSize,
  variants,
}: Experiment): void => {
  const totalWeight = variants.reduce((sum, { weight }) => sum + weight, 0);
  const controlCount = variants.filter(({ isControl }) => isControl).length;
  const problems: string[] = [];

  if (conversionAction === null) {
    problems.push('전환 목표를 정해 주세요.');
  }
  if (targetSampleSize === null) {
    problems.push('목표 표본 수를 정해 주세요.');
  }
  if (variants.length < 2) {
    problems.push('그룹을 2개 이상 만들어 주세요.');
  }
  if (controlCount !== 1) {
    problems.push('기준 그룹을 하나만 정해 주세요.');
  }
  if (totalWeight !== TOTAL_WEIGHT) {
    problems.push('그룹 비율의 합을 100%로 맞춰 주세요.');
  }

  if (problems.length > 0) {
    throw new ServiceError('INVALID_TRANSITION', problems.join(' '));
  }
};

const startExperiment = async (id: number): Promise<Experiment> => {
  const experiment = await getExperiment(id);

  if (experiment.status === 'PAUSED') {
    return saveExperiment(experiment, { status: 'RUNNING' });
  }
  if (experiment.status !== 'DRAFT') {
    throw new ServiceError(
      'INVALID_TRANSITION',
      '초안이거나 중단한 실험만 시작할 수 있습니다.',
    );
  }

  checkReadyToStart(experiment);
  return saveExperiment(experiment, {
    status: 'RUNNING',
    startedAt: new Date(),
  });
};

const pauseExperiment = async (id: number): Promise<Experiment> => {
  const experiment = await getExperiment(id);

  if (experiment.status !== 'RUNNING') {
    throw new ServiceError(
      'INVALID_TRANSITION',
      '실행 중인 실험만 중단할 수 있습니다.',
    );
  }

  return saveExperiment(experiment, { status: 'PAUSED' });
};

const completeExperiment = async (
  id: number,
  winnerVariantKey: string,
): Promise<Experiment> => {
  const experiment = await getExperiment(id);

  if (experiment.status !== 'RUNNING' && experiment.status !== 'PAUSED') {
    throw new ServiceError(
      'INVALID_TRANSITION',
      '실행 중이거나 중단한 실험만 종료할 수 있습니다.',
    );
  }
  if (!experiment.variants.some(({ key }) => key === winnerVariantKey)) {
    throw new ServiceError(
      'VALIDATION_ERROR',
      '승리 그룹이 이 실험의 그룹이 아닙니다.',
    );
  }

  return saveExperiment(experiment, {
    status: 'ENDED',
    endedAt: new Date(),
    winnerVariant: {
      connect: {
        experimentId_key: { experimentId: id, key: winnerVariantKey },
      },
    },
  });
};

export const experimentService: ExperimentService = {
  listExperiments,
  createExperiment,
  getExperiment,
  updateExperiment,
  startExperiment,
  pauseExperiment,
  completeExperiment,
};
