import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { request } from './request.js';

const URL = 'http://api.test/events';
const fetchMock = vi.fn<typeof fetch>();

const respondWithUnfinishedBody = (signal: AbortSignal): Response => {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"assignments":['));
        signal.addEventListener('abort', () => controller.error(signal.reason));
      },
    }),
  );
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('응답 본문을 읽는 도중에도 제한 시간이 지나면 취소한다', async () => {
  fetchMock.mockImplementationOnce(async (_url, init) => {
    if (!init?.signal) throw new Error('취소 신호가 없습니다.');

    return respondWithUnfinishedBody(init.signal);
  });
  const readResponse = vi.fn((response: Response) => response.json());
  const onRejected = vi.fn();
  const pendingPost = request
    .post(URL, {}, { timeoutMs: 300 }, readResponse)
    .catch(onRejected);

  await vi.advanceTimersByTimeAsync(299);
  expect(readResponse).toHaveBeenCalledTimes(1);
  expect(onRejected).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  await pendingPost;
  expect(onRejected).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'AbortError' }),
  );
  expect(vi.getTimerCount()).toBe(0);
});

test('응답을 다 읽으면 타이머를 정리하고 나중에 취소하지 않는다', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ ok: true }));

  expect(
    await request.post(URL, {}, { timeoutMs: 300 }, (response) =>
      response.json(),
    ),
  ).toEqual({ ok: true });
  expect(vi.getTimerCount()).toBe(0);

  await vi.advanceTimersByTimeAsync(300);
  expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
});

test('네트워크 오류를 그대로 전달하고 타이머를 정리한다', async () => {
  const error = new TypeError('실패');
  fetchMock.mockRejectedValueOnce(error);

  await expect(
    request.post(URL, {}, { timeoutMs: 300 }, () => null),
  ).rejects.toBe(error);
  expect(vi.getTimerCount()).toBe(0);
});

test('응답을 읽다가 난 오류를 그대로 전달하고 타이머를 정리한다', async () => {
  const error = new Error('형식 오류');
  fetchMock.mockResolvedValueOnce(new Response(null));

  await expect(
    request.post(URL, {}, { timeoutMs: 300 }, () => {
      throw error;
    }),
  ).rejects.toBe(error);
  expect(vi.getTimerCount()).toBe(0);
});

test('본문을 JSON으로 POST하고 keepalive를 전달한다', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));
  await request.post(
    URL,
    { name: '예약' },
    { timeoutMs: 300, keepalive: true },
    () => null,
  );

  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
    URL,
    expect.objectContaining({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"예약"}',
      keepalive: true,
    }),
  );
});
