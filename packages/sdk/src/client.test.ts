// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createABTest,
  type ABTestClient,
  type ABTestClientOptions,
} from './index.js';

type SentRequest = {
  url: string;
  keepalive: boolean | undefined;
  body: {
    visitorId: string;
    experimentKeys?: string[];
    events?: {
      eventId: string;
      type: string;
      name?: string;
      experimentKey?: string;
      occurredAt: string;
    }[];
  };
};

const API_URL = 'http://api.test';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const fetchMock = vi.fn<typeof fetch>();

const createClient = (options?: Partial<ABTestClientOptions>): ABTestClient => {
  return createABTest({ apiUrl: API_URL, ...options });
};

const respondWithVariant = (variantKey: string | null): Response => {
  return Response.json({
    assignments: [{ experimentKey: 'button', variantKey }],
  });
};

const mockApi = (options: {
  variantKey?: string | null;
  respondToEvents?: () => Response | Promise<Response>;
}): void => {
  fetchMock.mockImplementation(async (url) => {
    if (String(url).endsWith('/assignments')) {
      return respondWithVariant(options.variantKey ?? null);
    }

    return options.respondToEvents?.() ?? new Response(null, { status: 202 });
  });
};

const getSentRequests = (path: string): SentRequest[] => {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith(path))
    .map(([url, init]) => ({
      url: String(url),
      keepalive: init?.keepalive,
      body: JSON.parse(String(init?.body)),
    }));
};

const getSentEvents = () => {
  return getSentRequests('/events').map(({ body }) => body.events ?? []);
};

const waitForFlush = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(1000);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  window.localStorage.clear();
  vi.spyOn(window, 'addEventListener');
  vi.spyOn(document, 'addEventListener');
  mockApi({});
});

afterEach(() => {
  vi.mocked(window.addEventListener).mock.calls.forEach(([type, listener]) =>
    window.removeEventListener(type, listener),
  );
  vi.mocked(document.addEventListener).mock.calls.forEach(([type, listener]) =>
    document.removeEventListener(type, listener),
  );
  fetchMock.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('방문자 ID를 저장해 다음 클라이언트에서도 쓴다', () => {
  const visitorId = createClient().getVisitorId();

  expect(visitorId).toMatch(UUID_PATTERN);
  expect(createClient().getVisitorId()).toBe(visitorId);
});

test.each(['getItem', 'setItem'] as const)(
  '저장소의 %s이 막혀 있으면 방문자 ID를 메모리에 유지한다',
  (method) => {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('막힘', 'SecurityError');
    });
    const client = createClient();
    const visitorId = client.getVisitorId();

    expect(visitorId).toMatch(UUID_PATTERN);
    expect(client.getVisitorId()).toBe(visitorId);
  },
);

test('crypto.randomUUID가 없어도 UUID를 만든다', () => {
  vi.stubGlobal('crypto', {
    getRandomValues: (bytes: Uint8Array) => bytes.fill(255),
  });

  expect(createClient().getVisitorId()).toBe(
    'ffffffff-ffff-4fff-bfff-ffffffffffff',
  );
});

test('계약에 맞게 할당을 요청한다', async () => {
  mockApi({ variantKey: 'b' });
  const client = createClient({ apiUrl: `${API_URL}/` });

  expect(await client.getVariant('button')).toBe('b');
  expect(getSentRequests('/assignments')).toEqual([
    {
      url: `${API_URL}/assignments`,
      keepalive: false,
      body: { visitorId: client.getVisitorId(), experimentKeys: ['button'] },
    },
  ]);
});

test('같은 실험의 동시 요청을 하나로 합친다', async () => {
  mockApi({ variantKey: 'b' });
  const client = createClient();

  expect(
    await Promise.all([
      client.getVariant('button'),
      client.getVariant('button'),
    ]),
  ).toEqual(['b', 'b']);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test.each(['b', null])('정상 응답 %s을 캐시한다', async (variantKey) => {
  mockApi({ variantKey });
  const client = createClient();
  await client.getVariant('button');

  expect(await client.getVariant('button')).toBe(variantKey);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('시간 안에 응답이 없으면 null을 돌려주고 캐시하지 않는다', async () => {
  fetchMock.mockImplementationOnce(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new Error('취소됨')),
        );
      }),
  );
  const client = createClient();
  const onSettled = vi.fn();
  const variant = client.getVariant('button').then(onSettled);

  await vi.advanceTimersByTimeAsync(999);
  expect(onSettled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await variant;
  expect(onSettled).toHaveBeenCalledWith(null);

  mockApi({ variantKey: 'b' });
  expect(await client.getVariant('button')).toBe('b');
});

test.each([
  ['네트워크 오류', () => Promise.reject(new TypeError('실패'))],
  ['500 응답', async () => new Response(null, { status: 500 })],
  ['JSON이 아닌 응답', async () => new Response('<html>')],
  ['요청한 실험이 없는 응답', async () => Response.json({ assignments: [] })],
  ['형식이 다른 응답', async () => Response.json({})],
])('%s이면 null을 돌려주고 캐시하지 않는다', async (_name, respond) => {
  fetchMock.mockImplementationOnce(respond);
  const client = createClient();
  expect(await client.getVariant('button')).toBeNull();

  mockApi({ variantKey: 'b' });
  expect(await client.getVariant('button')).toBe('b');
});

test('timeoutMs로 할당 제한 시간을 바꾼다', async () => {
  fetchMock.mockImplementationOnce(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new Error('취소됨')),
        );
      }),
  );
  const onSettled = vi.fn();
  void createClient({ timeoutMs: 50 }).getVariant('button').then(onSettled);

  await vi.advanceTimersByTimeAsync(49);
  expect(onSettled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(onSettled).toHaveBeenCalledWith(null);
});

test('실험마다 따로 요청하고 그룹을 섞지 않는다', async () => {
  fetchMock.mockImplementation(async (_url, init) => {
    const { experimentKeys } = JSON.parse(String(init?.body));
    const [experimentKey] = experimentKeys;

    return Response.json({
      assignments: [{ experimentKey, variantKey: `${experimentKey}-b` }],
    });
  });
  const client = createClient();

  expect(
    await Promise.all([client.getVariant('button'), client.getVariant('list')]),
  ).toEqual(['button-b', 'list-b']);
  expect(
    getSentRequests('/assignments').map(({ body }) => body.experimentKeys),
  ).toEqual([['button'], ['list']]);
});

test('노출은 클라이언트마다 실험별로 한 번만 보낸다', async () => {
  mockApi({ variantKey: 'b' });
  const client = createClient();
  await client.getVariant('button');
  const occurredAt = new Date().toISOString();
  client.trackExposure('button');
  client.trackExposure('button');
  await waitForFlush();
  client.trackExposure('button');
  await waitForFlush();

  expect(getSentEvents()).toEqual([
    [
      {
        eventId: expect.stringMatching(UUID_PATTERN),
        type: 'exposure',
        experimentKey: 'button',
        occurredAt,
      },
    ],
  ]);
});

test('그룹이 null이거나 할당받지 않은 실험은 노출을 보내지 않는다', async () => {
  const client = createClient();
  await client.getVariant('button');
  client.trackExposure('button');
  client.trackExposure('unknown');
  await waitForFlush();

  expect(getSentEvents()).toEqual([]);
});

test('전환은 호출할 때마다 보낸다', async () => {
  const client = createClient();
  client.trackConversion('reserved');
  client.trackConversion('reserved');
  await waitForFlush();

  const events = getSentEvents().flat();
  expect(events.map(({ type, name }) => [type, name])).toEqual([
    ['conversion', 'reserved'],
    ['conversion', 'reserved'],
  ]);
  expect(new Set(events.map(({ eventId }) => eventId)).size).toBe(2);
});

test('메서드를 구조 분해해서 써도 동작한다', async () => {
  mockApi({ variantKey: 'b' });
  const { getVisitorId, getVariant, trackExposure, trackConversion } =
    createClient();
  expect(getVisitorId()).toMatch(UUID_PATTERN);
  expect(await getVariant('button')).toBe('b');
  trackExposure('button');
  trackConversion('reserved');
  await waitForFlush();

  expect(
    getSentEvents().map((events) => events.map(({ type }) => type)),
  ).toEqual([['exposure', 'conversion']]);
});

test('공개한 메서드만 클라이언트에 담는다', () => {
  expect(Object.keys(createClient()).sort()).toEqual([
    'getVariant',
    'getVisitorId',
    'trackConversion',
    'trackExposure',
  ]);
});
