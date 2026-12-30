import { z } from 'zod';

export const keySchema = z
  .string()
  .max(100)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    '영문 소문자, 숫자, 하이픈만 쓸 수 있습니다.',
  );
