import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { requestVariant } from './assignment.js';

const fetchMock = vi.fn<typeof fetch>();

const requestButtonVariant = (): Promise<string | null> => {
  return requestVariant({
    apiUrl: 'http://api.test',
    timeoutMs: 1000,
    visitorId: 'visitor',
    experimentKey: 'button',
  });
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

test.each(['b', null])(
  '여러 할당 중 요청한 실험의 그룹 %s을 고른다',
  async (variantKey) => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        assignments: [
          { experimentKey: 'button-color', variantKey: 'x' },
          { experimentKey: 'button', variantKey },
          { experimentKey: 'title', variantKey: 'y' },
        ],
      }),
    );

    expect(await requestButtonVariant()).toBe(variantKey);
  },
);

test.each([
  ['본문이 null', null],
  ['assignments가 null', { assignments: null }],
  ['assignments가 객체', { assignments: { experimentKey: 'button' } }],
  ['assignments가 문자열', { assignments: 'button' }],
  ['항목이 null', { assignments: [null] }],
  [
    'variantKey가 숫자',
    { assignments: [{ experimentKey: 'button', variantKey: 1 }] },
  ],
  ['variantKey가 없음', { assignments: [{ experimentKey: 'button' }] }],
  [
    '다른 실험만 있음',
    { assignments: [{ experimentKey: 'title', variantKey: 'b' }] },
  ],
])('응답 형식이 잘못되면 거부한다: %s', async (_name, body) => {
  fetchMock.mockResolvedValueOnce(Response.json(body));

  await expect(requestButtonVariant()).rejects.toThrow();
});

test('오류 상태의 응답은 본문이 올바라도 거부한다', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json(
      { assignments: [{ experimentKey: 'button', variantKey: 'b' }] },
      { status: 500 },
    ),
  );

  await expect(requestButtonVariant()).rejects.toThrow('500');
});
