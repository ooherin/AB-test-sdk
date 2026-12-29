import type { ErrorCode } from '@ab-test/shared';

/** 서비스가 던지면 라우터가 code에 맞는 HTTP 상태와 오류 응답으로 바꾼다. */
export class ServiceError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}
