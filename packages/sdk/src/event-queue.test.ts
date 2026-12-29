import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createEventQueue,
  type ABTestEvent,
  type EventQueue,
} from './event-queue.js';

type PendingRequest = { eventIds: string[]; respond: (status: number) => void };

let queue: EventQueue;
let requests: PendingRequest[] = [];

const addEvents = (...eventIds: string[]): void => {
  eventIds.forEach((eventId) => queue.add(createEvent(eventId)));
};

const createEvent = (eventId: string): ABTestEvent => {
  return {
    eventId,
    type: 'conversion',
    name: 'reserved',
    occurredAt: '2026-01-01T00:00:00.000Z',
  };
};

const createEventIds = (count: number): string[] => {
  return Array.from({ length: count }, (_, index) => `event-${index}`);
};

const getSentEventIds = (): string[][] => {
  return requests.map(({ eventIds }) => eventIds);
};

const respond = async (requestIndex: number, status: number): Promise<void> => {
  const request = requests[requestIndex];
  if (!request) throw new Error(`${requestIndex}번 요청이 없습니다.`);

  request.respond(status);
  await vi.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  requests = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((_url, init) => {
      const { events }: { events: ABTestEvent[] } = JSON.parse(
        String(init?.body),
      );

      return new Promise((resolve) => {
        requests.push({
          eventIds: events.map(({ eventId }) => eventId),
          respond: (status) => resolve(new Response(null, { status })),
        });
      });
    }),
  );
  queue = createEventQueue({
    apiUrl: 'http://api.test',
    getVisitorId: () => 'visitor',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('보낼 이벤트가 없으면 요청 없이 flush가 끝난다', async () => {
  await queue.flush();

  expect(requests).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});

test('전송이 끝나면 타이머가 남지 않는다', async () => {
  addEvents('a');
  const flushed = queue.flush();
  await respond(0, 202);
  await flushed;

  expect(vi.getTimerCount()).toBe(0);
});

test('flush가 끝나는 어느 순간에 추가하고 flush해도 그 이벤트까지 보낸다', async () => {
  for (let microtaskCount = 0; microtaskCount < 20; microtaskCount += 1) {
    requests = [];
    addEvents('a');
    void queue.flush();
    requests[0]?.respond(202);
    for (let index = 0; index < microtaskCount; index += 1) {
      await Promise.resolve();
    }
    addEvents('b');
    const onFlushed = vi.fn();
    void queue.flush().then(onFlushed);
    await vi.advanceTimersByTimeAsync(0);

    expect(getSentEventIds(), `마이크로태스크 ${microtaskCount}개 뒤`).toEqual([
      ['a'],
      ['b'],
    ]);
    expect(onFlushed).not.toHaveBeenCalled();
    await respond(1, 202);
    expect(onFlushed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  }
});

test('flush가 끝나는 어느 순간에 추가만 해도 1초 안에 보낸다', async () => {
  for (let microtaskCount = 0; microtaskCount < 20; microtaskCount += 1) {
    requests = [];
    addEvents('a');
    void queue.flush();
    requests[0]?.respond(202);
    for (let index = 0; index < microtaskCount; index += 1) {
      await Promise.resolve();
    }
    addEvents('b');
    await vi.advanceTimersByTimeAsync(1000);

    expect(getSentEventIds(), `마이크로태스크 ${microtaskCount}개 뒤`).toEqual([
      ['a'],
      ['b'],
    ]);
    await respond(1, 202);
  }
});

test('재시도에 섞인 새 이벤트도 첫 전송부터 세 번까지 재시도한다', async () => {
  addEvents('old');
  void queue.flush();
  await respond(0, 503);
  addEvents('new');
  await vi.advanceTimersByTimeAsync(1000);
  await respond(1, 503);
  await vi.advanceTimersByTimeAsync(2000);
  await respond(2, 503);
  await vi.advanceTimersByTimeAsync(4000);
  await respond(3, 503);
  await vi.advanceTimersByTimeAsync(4000);
  await respond(4, 503);
  await vi.advanceTimersByTimeAsync(60_000);

  expect(getSentEventIds()).toEqual([
    ['old'],
    ['old', 'new'],
    ['old', 'new'],
    ['old', 'new'],
    ['new'],
  ]);
  expect(vi.getTimerCount()).toBe(0);
});

test('재시도를 기다리는 동안 10개가 쌓여도 간격을 지키고 10개씩 보낸다', async () => {
  addEvents('old');
  void queue.flush();
  await respond(0, 503);
  const eventIds = createEventIds(10);
  addEvents(...eventIds);
  await vi.advanceTimersByTimeAsync(999);
  expect(requests).toHaveLength(1);

  await vi.advanceTimersByTimeAsync(1);
  await respond(1, 202);
  expect(getSentEventIds()).toEqual([
    ['old'],
    ['old', ...eventIds.slice(0, 9)],
    eventIds.slice(9),
  ]);
});

test('전송 중에 페이지가 숨겨지면 아직 보내지 않은 이벤트만 보낸다', async () => {
  addEvents('sending');
  void queue.flush();
  addEvents('waiting');
  queue.flushOnPageHide();
  queue.flushOnPageHide();
  expect(getSentEventIds()).toEqual([['sending'], ['waiting']]);

  await respond(0, 202);
  await respond(1, 202);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(requests).toHaveLength(2);
  expect(vi.getTimerCount()).toBe(0);
});

test('페이지가 숨겨지면 10개가 넘는 이벤트를 나눠서 바로 보낸다', () => {
  const eventIds = createEventIds(25);
  addEvents('sending');
  void queue.flush();
  addEvents(...eventIds);
  queue.flushOnPageHide();

  expect(getSentEventIds()).toEqual([
    ['sending'],
    eventIds.slice(0, 10),
    eventIds.slice(10, 20),
    eventIds.slice(20),
  ]);
});

test('숨김 전송이 성공해도 그 뒤에 추가된 이벤트는 1초를 모아서 보낸다', async () => {
  addEvents('hidden');
  queue.flushOnPageHide();
  addEvents('new');
  await respond(0, 202);
  await vi.advanceTimersByTimeAsync(999);
  expect(requests).toHaveLength(1);

  await vi.advanceTimersByTimeAsync(1);
  expect(getSentEventIds()).toEqual([['hidden'], ['new']]);
});

test('숨김 전송이 계속 실패하면 간격을 늘려 세 번까지만 재시도한다', async () => {
  addEvents('a');
  queue.flushOnPageHide();
  for (const [index, delayMs] of [1000, 2000, 4000].entries()) {
    await respond(index, 503);
    await vi.advanceTimersByTimeAsync(delayMs - 1);
    expect(requests).toHaveLength(index + 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(index + 2);
  }
  await respond(3, 503);
  await vi.advanceTimersByTimeAsync(60_000);

  expect(getSentEventIds()).toEqual([['a'], ['a'], ['a'], ['a']]);
  expect(vi.getTimerCount()).toBe(0);
});

test('숨김 전송이 실패한 뒤 앞선 전송이 끝나도 재시도 간격을 지킨다', async () => {
  addEvents('sending');
  void queue.flush();
  addEvents('hidden');
  queue.flushOnPageHide();
  await respond(1, 503);
  await respond(0, 202);
  await vi.advanceTimersByTimeAsync(999);
  expect(requests).toHaveLength(2);

  await vi.advanceTimersByTimeAsync(1);
  expect(getSentEventIds()).toEqual([['sending'], ['hidden'], ['hidden']]);
});

test('숨김 전송이 실패한 뒤 새 이벤트가 쌓여도 재시도 간격을 지킨다', async () => {
  addEvents('hidden');
  queue.flushOnPageHide();
  await respond(0, 503);
  addEvents(...createEventIds(10));
  await vi.advanceTimersByTimeAsync(999);
  expect(requests).toHaveLength(1);

  await vi.advanceTimersByTimeAsync(1);
  expect(requests[1]?.eventIds).toContain('hidden');
});
