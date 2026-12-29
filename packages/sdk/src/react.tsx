'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { ABTestClient } from './client.js';

const EXPOSURE_RATIO = 0.5;

const ABTestContext = createContext<ABTestClient | null>(null);

export type ABTestProviderProps = {
  client: ABTestClient;
  children?: ReactNode;
};

export type ExperimentResult = {
  variantKey: string | null;
  isLoading: boolean;
  exposureRef: (element: Element | null) => void;
};

type LoadedVariant = {
  client: ABTestClient;
  experimentKey: string;
  variantKey: string | null;
};

export function ABTestProvider({
  client,
  children,
}: ABTestProviderProps): ReactElement {
  return (
    <ABTestContext.Provider value={client}>{children}</ABTestContext.Provider>
  );
}

function useABTestClient(): ABTestClient {
  const client = useContext(ABTestContext);
  if (!client) {
    throw new Error(
      `useExperiment 훅은 <ABTestProvider> 안에서만 쓸 수 있습니다.`,
    );
  }

  return client;
}

export function useExperiment(experimentKey: string): ExperimentResult {
  const client = useABTestClient();
  const [loadedVariant, setLoadedVariant] = useState<LoadedVariant | null>(
    null,
  );
  const [element, setElement] = useState<Element | null>(null);

  const isLoading =
    loadedVariant?.client !== client ||
    loadedVariant.experimentKey !== experimentKey;
  const variantKey = isLoading ? null : loadedVariant.variantKey;

  useEffect(() => {
    let isStale = false;
    void client.getVariant(experimentKey).then((variantKey) => {
      if (!isStale) setLoadedVariant({ client, experimentKey, variantKey });
    });

    return () => {
      isStale = true;
    };
  }, [client, experimentKey]);

  useEffect(() => {
    if (!element || variantKey === null) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const isExposed = entries.some(
          (entry) =>
            entry.isIntersecting && entry.intersectionRatio >= EXPOSURE_RATIO,
        );
        if (!isExposed) return;

        client.trackExposure(experimentKey);
        observer.disconnect();
      },
      { threshold: EXPOSURE_RATIO },
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, [client, experimentKey, variantKey, element]);

  return { variantKey, isLoading, exposureRef: setElement };
}
