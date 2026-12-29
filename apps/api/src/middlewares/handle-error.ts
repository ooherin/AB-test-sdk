import type { ErrorCode, ErrorResponse } from '@ab-test/shared';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { ServiceError } from '../services/service-error.js';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  DUPLICATE_KEY: 409,
  INVALID_TRANSITION: 409,
  FIELD_LOCKED: 409,
  INTERNAL_ERROR: 500,
};

const toServiceError = (error: unknown): ServiceError => {
  if (error instanceof ServiceError) return error;
  if (error instanceof ZodError) {
    const message = error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join(' / ');
    return new ServiceError('VALIDATION_ERROR', message);
  }
  if (error instanceof SyntaxError) {
    return new ServiceError('VALIDATION_ERROR', 'JSON 형식이 잘못되었습니다.');
  }

  console.error('처리하지 못한 오류', error);
  return new ServiceError('INTERNAL_ERROR', '서버에서 오류가 발생했습니다.');
};

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const { code, message } = toServiceError(error);
  res
    .status(STATUS_BY_CODE[code])
    .json({ error: { code, message } } satisfies ErrorResponse);
};
