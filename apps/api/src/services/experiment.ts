import type { Experiment } from '@ab-test/shared';
import type { Prisma } from '../generated/prisma/client.js';

export const experimentInclude = {
  variants: { orderBy: { id: 'asc' } },
  winnerVariant: true,
} satisfies Prisma.ExperimentInclude;

type ExperimentRow = Prisma.ExperimentGetPayload<{
  include: typeof experimentInclude;
}>;

export const toExperiment = (row: ExperimentRow): Experiment => {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    hypothesis: row.hypothesis,
    status: row.status,
    trafficRatio: row.trafficRatio,
    conversionAction: row.conversionAction,
    targetSampleSize: row.targetSampleSize,
    variants: row.variants.map(({ key, name, isControl, weight }) => ({
      key,
      name,
      isControl,
      weight,
    })),
    winnerVariantKey: row.winnerVariant?.key ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
  };
};
