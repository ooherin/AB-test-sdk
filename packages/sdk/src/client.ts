import { requestVariant } from './assignment.js';
import { createEventQueue } from './event-queue.js';
import { createUuid } from './utils/uuid.js';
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

/** SSR 중에도 에러 없이 호출할 수 있도록, 아무 동작도 하지 않는 클라이언트를 만든다. */
const createServerClient = (): ABTestClient => {
  const getVisitorId = (): string => '';
  const getVariant = async (): Promise<null> => null;
  const trackExposure = (): void => {};
  const trackConversion = (): void => {};

  return { getVisitorId, getVariant, trackExposure, trackConversion };
};

const createBrowserClient = (
  apiUrl: string,
  timeoutMs: number,
): ABTestClient => {
  const variantKeys = new Map<string, string | null>();
  const variantRequests = new Map<string, Promise<string | null>>();
  const exposedExperimentKeys = new Set<string>();
  let visitorId: string | undefined;

  const getVisitorId = (): string => {
    if (visitorId === undefined) visitorId = loadVisitorId();

    return visitorId;
  };

  const loadVariant = async (experimentKey: string): Promise<string | null> => {
    try {
      const variantKey = await requestVariant({
        apiUrl,
        timeoutMs,
        visitorId: getVisitorId(),
        experimentKey,
      });
      // trackExposure에서 배정된 그룹이 있는지 확인할 때 쓴다
      variantKeys.set(experimentKey, variantKey);
      return variantKey;
    } catch {
      // 실패한 요청은 지워서 다음에 다시 요청할 수 있게 한다
      variantRequests.delete(experimentKey);
      return null;
    }
  };

  const eventQueue = createEventQueue({ apiUrl, getVisitorId });

  const getVariant = async (experimentKey: string): Promise<string | null> => {
    const previousRequest = variantRequests.get(experimentKey);
    if (previousRequest) return previousRequest;

    const request = loadVariant(experimentKey);
    variantRequests.set(experimentKey, request);

    return request;
  };

  const trackExposure = (experimentKey: string): void => {
    if (variantKeys.get(experimentKey) == null) return;
    if (exposedExperimentKeys.has(experimentKey)) return;

    exposedExperimentKeys.add(experimentKey);
    eventQueue.add({
      eventId: createUuid(),
      type: 'exposure',
      experimentKey,
      occurredAt: new Date().toISOString(),
    });
  };

  const trackConversion = (name: string): void => {
    eventQueue.add({
      eventId: createUuid(),
      type: 'conversion',
      name,
      occurredAt: new Date().toISOString(),
    });
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') eventQueue.flushOnPageHide();
  });

  window.addEventListener('pagehide', eventQueue.flushOnPageHide);

  return { getVisitorId, getVariant, trackExposure, trackConversion };
};

export const createABTest = (options: ABTestClientOptions): ABTestClient => {
  if (typeof window === 'undefined') return createServerClient();

  return createBrowserClient(
    options.apiUrl.replace(/\/+$/, ''),
    options.timeoutMs ?? 1000,
  );
};
