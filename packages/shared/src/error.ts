export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'DUPLICATE_KEY'
  | 'INVALID_TRANSITION'
  | 'FIELD_LOCKED';

export type ErrorResponse = {
  error: { code: ErrorCode; message: string };
};
