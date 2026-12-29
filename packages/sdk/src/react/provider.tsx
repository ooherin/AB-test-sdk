'use client';

import {
  createContext,
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { ABTestClient } from '../client.js';

const ABTestContext = createContext<ABTestClient | null>(null);

export type ABTestProviderProps = {
  client: ABTestClient;
  children?: ReactNode;
};

export const ABTestProvider = ({
  client,
  children,
}: ABTestProviderProps): ReactElement => {
  return (
    <ABTestContext.Provider value={client}>{children}</ABTestContext.Provider>
  );
};

export const useABTestClient = (): ABTestClient => {
  const client = useContext(ABTestContext);
  if (!client) {
    throw new Error(
      `useExperiment 훅은 <ABTestProvider> 안에서만 쓸 수 있습니다.`,
    );
  }

  return client;
};
