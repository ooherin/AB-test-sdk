import { postJson } from './request.js';

function findVariantKey(body: unknown, experimentKey: string): string | null {
  const { assignments } = body as { assignments: unknown[] };

  const assignment = assignments.find(
    (item) =>
      (item as { experimentKey?: unknown }).experimentKey === experimentKey,
  ) as { variantKey?: unknown } | undefined;

  const variantKey = assignment?.variantKey;
  if (variantKey !== null && typeof variantKey !== 'string') {
    throw new Error('할당 응답의 형식이 올바르지 않습니다.');
  }

  return variantKey;
}

export function requestVariant(options: {
  apiUrl: string;
  timeoutMs: number;
  visitorId: string;
  experimentKey: string;
}): Promise<string | null> {
  const { apiUrl, timeoutMs, visitorId, experimentKey } = options;

  return postJson(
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
}
