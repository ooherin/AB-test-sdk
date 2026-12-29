import { postJson } from './request.js';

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

function getRetryDelay(failureCount: number): number {
  return RETRY_BASE_DELAY_MS * 2 ** (failureCount - 1);
}

export function createEventQueue(options: {
  apiUrl: string;
  getVisitorId: () => string;
}): EventQueue {
  const waiting: QueuedEvent[] = [];
  let flushing: Promise<void> | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let retryAt = 0;

  async function canRetryAfterSending(batch: QueuedEvent[]): Promise<boolean> {
    try {
      return await postJson(
        `${options.apiUrl}/events`,
        {
          visitorId: options.getVisitorId(),
          events: batch.map(({ event }) => event),
        },
        { timeoutMs: REQUEST_TIMEOUT_MS, keepalive: true },
        ({ status }) => status === 429 || status >= 500,
      );
    } catch {
      return true;
    }
  }

  async function sendNextBatch(): Promise<void> {
    const batch = waiting.splice(0, BATCH_SIZE);
    const canRetry = await canRetryAfterSending(batch);
    if (!canRetry) return;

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
  }

  function waitForRetry(delayMs: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }

  async function sendAll(): Promise<void> {
    while (waiting.length > 0) {
      const retryDelay = retryAt - performance.now();
      if (retryDelay > 0) await waitForRetry(retryDelay);
      else await sendNextBatch();
    }
    flushing = null;
  }

  function cancelFlushTimer(): void {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }

  function scheduleFlush(): void {
    if (flushing || flushTimer !== undefined) return;

    flushTimer = setTimeout(() => void flush(), FLUSH_DELAY_MS);
  }

  function flush(): Promise<void> {
    cancelFlushTimer();
    if (waiting.length > 0) flushing ??= sendAll();

    return flushing ?? Promise.resolve();
  }

  return {
    add(event) {
      waiting.push({ event, failureCount: 0 });
      if (waiting.length >= BATCH_SIZE) void flush();
      else scheduleFlush();
    },
    flush,
    flushOnPageHide() {
      cancelFlushTimer();
      while (waiting.length > 0) {
        void sendNextBatch().then(() => {
          if (waiting.length > 0) scheduleFlush();
        });
      }
    },
  };
}
