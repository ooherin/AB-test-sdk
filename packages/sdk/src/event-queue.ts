import { request } from './utils/request.js';

export type ABTestEvent = { eventId: string; occurredAt: string } & (
  | { type: 'exposure'; experimentKey: string }
  | { type: 'conversion'; name: string }
);

type QueuedEvent = { event: ABTestEvent; failureCount: number };

export type EventQueue = {
  add(event: ABTestEvent): void;
  flush(): Promise<void>;
  flushOnPageHide(): void;
};

const BATCH_SIZE = 10;
const FLUSH_DELAY_MS = 1000;
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 10_000;

const getRetryDelay = (failureCount: number): number => {
  return RETRY_BASE_DELAY_MS * 2 ** (failureCount - 1);
};

export const createEventQueue = (options: {
  apiUrl: string;
  getVisitorId: () => string;
}): EventQueue => {
  const waiting: QueuedEvent[] = [];
  let flushing: Promise<void> | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let retryAt = 0;

  const postEvents = async (
    batch: QueuedEvent[],
  ): Promise<{ shouldRetry: boolean }> => {
    try {
      return await request.post(
        `${options.apiUrl}/events`,
        {
          visitorId: options.getVisitorId(),
          events: batch.map(({ event }) => event),
        },
        { timeoutMs: REQUEST_TIMEOUT_MS, keepalive: true },
        ({ status }) => ({ shouldRetry: status === 429 || status >= 500 }),
      );
    } catch {
      return { shouldRetry: true };
    }
  };

  const scheduleRetry = (batch: QueuedEvent[]): void => {
    const retries = batch
      .map(({ event, failureCount }) => ({
        event,
        failureCount: failureCount + 1,
      }))
      .filter(({ failureCount }) => failureCount <= MAX_RETRIES);
    if (retries.length === 0) return;

    waiting.unshift(...retries);
    const failureCount = Math.max(
      ...retries.map(({ failureCount }) => failureCount),
    );
    retryAt = Math.max(
      retryAt,
      performance.now() + getRetryDelay(failureCount),
    );
  };

  const sendNextBatch = async (): Promise<void> => {
    const batch = waiting.splice(0, BATCH_SIZE);
    const { shouldRetry } = await postEvents(batch);
    if (shouldRetry) scheduleRetry(batch);
  };

  const waitForRetry = (delayMs: number): Promise<void> => {
    return new Promise((resolve) => {
      setTimeout(resolve, delayMs);
    });
  };

  const sendAll = async (): Promise<void> => {
    while (waiting.length > 0) {
      const retryDelay = retryAt - performance.now();
      if (retryDelay > 0) await waitForRetry(retryDelay);
      else await sendNextBatch();
    }
    flushing = null;
  };

  const cancelFlushTimer = (): void => {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  };

  const scheduleFlush = (): void => {
    if (flushing || flushTimer !== undefined) return;

    flushTimer = setTimeout(() => void flush(), FLUSH_DELAY_MS);
  };

  const flush = (): Promise<void> => {
    cancelFlushTimer();
    if (waiting.length > 0 && !flushing) flushing = sendAll();

    return flushing ?? Promise.resolve();
  };

  const add = (event: ABTestEvent): void => {
    waiting.push({ event, failureCount: 0 });
    if (waiting.length >= BATCH_SIZE) void flush();
    else scheduleFlush();
  };

  const flushOnPageHide = (): void => {
    cancelFlushTimer();
    while (waiting.length > 0) {
      void sendNextBatch().then(() => {
        if (waiting.length > 0) scheduleFlush();
      });
    }
  };

  return { add, flush, flushOnPageHide };
};
