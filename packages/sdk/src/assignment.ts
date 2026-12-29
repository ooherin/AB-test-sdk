import { request } from './utils/request.js';

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null;
};

const findVariantKey = (
  body: unknown,
  experimentKey: string,
): string | null => {
  if (!isRecord(body) || !Array.isArray(body.assignments)) {
    throw new Error('할당 응답의 형식이 올바르지 않습니다.');
  }

  const assignments: unknown[] = body.assignments;
  const assignment = assignments
    .filter(isRecord)
    .find((item) => item.experimentKey === experimentKey);

  const variantKey = assignment?.variantKey;
  if (variantKey !== null && typeof variantKey !== 'string') {
    throw new Error('할당 응답의 형식이 올바르지 않습니다.');
  }

  return variantKey;
};

export const requestVariant = (options: {
  apiUrl: string;
  timeoutMs: number;
  visitorId: string;
  experimentKey: string;
}): Promise<string | null> => {
  const { apiUrl, timeoutMs, visitorId, experimentKey } = options;

  return request.post(
    `${apiUrl}/assignments`,
    { visitorId, experimentKeys: [experimentKey] },
    { timeoutMs },
    async (response) => {
      if (!response.ok) {
        throw new Error(`할당 요청이 실패했습니다. (${response.status})`);
      }

      return findVariantKey(await response.json(), experimentKey);
    },
  );
};
