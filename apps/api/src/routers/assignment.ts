import type { AssignmentsRequest, AssignmentsResponse } from '@ab-test/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { AssignmentService } from '../services/types.js';
import { keySchema } from './key-schema.js';

const assignmentsSchema = z.object({
  /** 대소문자만 다른 ID가 다른 그룹을 받지 않도록 소문자로 맞춘다. */
  visitorId: z.uuid().toLowerCase(),
  experimentKeys: z.array(keySchema).min(1).max(50),
}) satisfies z.ZodType<AssignmentsRequest>;

export const createAssignmentRouter = (
  assignmentService: AssignmentService,
): Router => {
  const router = Router();

  router.post('/', async (req, res) => {
    const request = assignmentsSchema.parse(req.body);
    const assignments = await assignmentService.getAssignments(request);

    res.json({ assignments } satisfies AssignmentsResponse);
  });

  return router;
};
