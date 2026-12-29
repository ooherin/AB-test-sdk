import { requestVariant } from './assignment.js';
import { createEventQueue } from './event-queue.js';
import { createUuid } from './uuid.js';
import { loadVisitorId } from './visitor.js';

export type ABTestClientOptions = {
  apiUrl: string;
  timeoutMs?: number;
};

export type ABTestClient = {
  getVisitorId(): string;
  getVariant(experimentKey: string): Promise<string | null>;
  trackExposure(experimentKey: string): void;
  trackConversion(name: string): void;
};

function createServerClient(): ABTestClient {
  return {
    getVisitorId: () => '',
    getVariant: async () => null,
    trackExposure: () => {},
    trackConversion: () => {},
  };
}

function createBrowserClient(apiUrl: string, timeoutMs: number): ABTestClient {
  const variantKeys = new Map<string, string | null>();
  const pendingVariants = new Map<string, Promise<string | null>>();
  const exposedExperimentKeys = new Set<string>();
  let visitorId: string | undefined;

  function getVisitorId(): string {
    visitorId ??= loadVisitorId();

    return visitorId;
  }

  async function loadVariant(experimentKey: string): Promise<string | null> {
    try {
      const variantKey = await requestVariant({
        apiUrl,
        timeoutMs,
        visitorId: getVisitorId(),
        experimentKey,
      });
      variantKeys.set(experimentKey, variantKey);

      return variantKey;
    } catch {
      return null;
    }
  }

  const eventQueue = createEventQueue({ apiUrl, getVisitorId });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') eventQueue.flushOnPageHide();
  });
  window.addEventListener('pagehide', eventQueue.flushOnPageHide);

  return {
    getVisitorId,
    async getVariant(experimentKey) {
      const variantKey = variantKeys.get(experimentKey);
      if (variantKey !== undefined) return variantKey;

      const pending = pendingVariants.get(experimentKey);
      if (pending) return pending;

      const loading = loadVariant(experimentKey).finally(() => {
        pendingVariants.delete(experimentKey);
      });
      pendingVariants.set(experimentKey, loading);

      return loading;
    },
    trackExposure(experimentKey) {
      if (typeof variantKeys.get(experimentKey) !== 'string') return;
      if (exposedExperimentKeys.has(experimentKey)) return;

      exposedExperimentKeys.add(experimentKey);
      eventQueue.add({
        eventId: createUuid(),
        type: 'exposure',
        experimentKey,
        occurredAt: new Date().toISOString(),
      });
    },
    trackConversion(name) {
      eventQueue.add({
        eventId: createUuid(),
        type: 'conversion',
        name,
        occurredAt: new Date().toISOString(),
      });
    },
  };
}

export function createABTest(options: ABTestClientOptions): ABTestClient {
  if (typeof window === 'undefined') return createServerClient();

  return createBrowserClient(
    options.apiUrl.replace(/\/+$/, ''),
    options.timeoutMs ?? 1000,
  );
}
