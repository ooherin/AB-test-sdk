import {
  EXPERIMENT_STATUSES,
  type CompleteExperimentRequest,
  type CreateExperimentRequest,
  type ExperimentListQuery,
  type ExperimentListResponse,
  type UpdateExperimentRequest,
} from '@ab-test/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { ExperimentService } from '../services/types.js';

const MAX_INT = 2_147_483_647;

const keySchema = z
  .string()
  .max(100)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    '영문 소문자, 숫자, 하이픈만 쓸 수 있습니다.',
  );
const nameSchema = z.string().trim().min(1).max(100);

const variantSchema = z.object({
  key: keySchema,
  name: nameSchema,
  isControl: z.boolean(),
  weight: z.int().min(1).max(10_000),
});

const createExperimentSchema = z.object({
  key: keySchema,
  name: nameSchema,
  hypothesis: z.string().trim().max(1000),
  trafficRatio: z.int().min(1).max(10_000),
  conversionAction: nameSchema.nullable(),
  targetSampleSize: z.int().min(1).max(MAX_INT).nullable(),
  variants: z
    .array(variantSchema)
    .max(4)
    .refine(
      (variants) =>
        new Set(variants.map(({ key }) => key)).size === variants.length,
      '그룹 키가 중복되었습니다.',
    ),
}) satisfies z.ZodType<CreateExperimentRequest>;

/** 만든 뒤에 바꿀 수 없는 key를 보내면 무시하지 않고 400으로 알린다. */
const updateExperimentSchema = createExperimentSchema
  .omit({ key: true })
  .partial()
  .strict() satisfies z.ZodType<UpdateExperimentRequest>;

const completeExperimentSchema = z.object({
  winnerVariantKey: keySchema,
}) satisfies z.ZodType<CompleteExperimentRequest>;

const listQuerySchema = z.object({
  status: z.enum(EXPERIMENT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
}) satisfies z.ZodType<ExperimentListQuery>;

const paramsSchema = z.object({
  id: z
    .string()
    .regex(/^\d+$/, '숫자만 쓸 수 있습니다.')
    .transform(Number)
    .pipe(z.int().min(1).max(MAX_INT)),
});

export const createExperimentRouter = (
  experimentService: ExperimentService,
): Router => {
  const router = Router();

  router.get('/', async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    const experiments = await experimentService.listExperiments(query);

    res.json({ experiments } satisfies ExperimentListResponse);
  });

  router.post('/', async (req, res) => {
    const input = createExperimentSchema.parse(req.body);
    const experiment = await experimentService.createExperiment(input);

    res.status(201).json(experiment);
  });

  router.get('/:id', async (req, res) => {
    const { id } = paramsSchema.parse(req.params);

    res.json(await experimentService.getExperiment(id));
  });

  router.patch('/:id', async (req, res) => {
    const { id } = paramsSchema.parse(req.params);
    const changes = updateExperimentSchema.parse(req.body);

    res.json(await experimentService.updateExperiment(id, changes));
  });

  router.post('/:id/start', async (req, res) => {
    const { id } = paramsSchema.parse(req.params);

    res.json(await experimentService.startExperiment(id));
  });

  router.post('/:id/pause', async (req, res) => {
    const { id } = paramsSchema.parse(req.params);

    res.json(await experimentService.pauseExperiment(id));
  });

  router.post('/:id/complete', async (req, res) => {
    const { id } = paramsSchema.parse(req.params);
    const { winnerVariantKey } = completeExperimentSchema.parse(req.body);

    res.json(await experimentService.completeExperiment(id, winnerVariantKey));
  });

  return router;
};
