import type { Assignment, AssignmentsRequest } from '@ab-test/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../prisma.js';
import { chooseVariant } from './choose-variant.js';
import type { AssignmentService } from './types.js';

const findExperiments = (visitorId: string, experimentKeys: string[]) => {
  return prisma.experiment.findMany({
    where: { key: { in: experimentKeys } },
    include: {
      variants: { orderBy: { id: 'asc' } },
      winnerVariant: true,
      assignments: { where: { visitorId }, include: { variant: true } },
    },
  });
};

type ExperimentRow = Awaited<ReturnType<typeof findExperiments>>[number];

const getAssignments = async ({
  visitorId,
  experimentKeys,
}: AssignmentsRequest): Promise<Assignment[]> => {
  const experiments = await findExperiments(visitorId, experimentKeys);
  const newAssignments: Prisma.AssignmentCreateManyInput[] = [];

  const assignVariant = (experiment: ExperimentRow): string | null => {
    const saved = experiment.assignments[0];
    if (saved) return saved.variant.key;

    const variant = chooseVariant(visitorId, experiment);
    if (!variant) return null;

    newAssignments.push({
      visitorId,
      experimentId: experiment.id,
      variantId: variant.id,
    });
    return variant.key;
  };

  /* 종료한 실험은 모두에게 승리 그룹을 주고, 초안이나 중단한 실험은 기준 화면이 보이게 null을 준다. */
  const getVariantKey = (experiment: ExperimentRow): string | null => {
    if (experiment.status === 'RUNNING') return assignVariant(experiment);
    if (experiment.status === 'ENDED') {
      return experiment.winnerVariant?.key ?? null;
    }

    return null;
  };

  const variantKeys = new Map(
    experiments.map((experiment) => [
      experiment.key,
      getVariantKey(experiment),
    ]),
  );

  if (newAssignments.length > 0) {
    // 동시에 온 요청도 같은 그룹을 계산하므로, 먼저 저장된 행이 있으면 건너뛰어도 된다
    await prisma.assignment.createMany({
      data: newAssignments,
      skipDuplicates: true,
    });
  }

  return experimentKeys.map((experimentKey) => ({
    experimentKey,
    variantKey: variantKeys.get(experimentKey) ?? null,
  }));
};

export const assignmentService: AssignmentService = { getAssignments };
