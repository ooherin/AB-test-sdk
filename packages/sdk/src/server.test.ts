import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import { createABTest } from './index.js';
import { ABTestProvider, useExperiment } from './react/index.js';

const BROWSER_GLOBALS = [
  'window',
  'document',
  'localStorage',
  'sessionStorage',
];

const watchBrowserGlobals = (): string[] => {
  const accessed: string[] = [];
  const originals = BROWSER_GLOBALS.map(
    (name) =>
      [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  BROWSER_GLOBALS.forEach((name) => {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        accessed.push(name);

        return undefined;
      },
    });
  });
  onTestFinished(() => {
    originals.forEach(([name, descriptor]) => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    });
  });

  return accessed;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test('서버에서는 import할 때 브라우저 전역에 접근하지 않는다', async () => {
  vi.resetModules();
  const accessed = watchBrowserGlobals();
  await import('./index.js');

  expect(accessed).toEqual([]);
});

test('서버에서는 window가 있는지만 확인하고 요청과 저장소 접근 없이 동작한다', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const accessed = watchBrowserGlobals();
  const client = createABTest({ apiUrl: 'http://api.test' });

  expect(client.getVisitorId()).toBe('');
  expect(await client.getVariant('button')).toBeNull();
  client.trackExposure('button');
  client.trackConversion('reserved');
  expect(accessed).toEqual(['window']);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('서버에서도 공개한 메서드만 클라이언트에 담는다', () => {
  expect(
    Object.keys(createABTest({ apiUrl: 'http://api.test' })).sort(),
  ).toEqual(['getVariant', 'getVisitorId', 'trackConversion', 'trackExposure']);
});

test('서버에서 렌더링하면 로딩 상태를 그린다', () => {
  const Experiment = () => {
    const { variantKey, isLoading } = useExperiment('button');

    return `${variantKey}/${isLoading}`;
  };

  const client = createABTest({ apiUrl: 'http://api.test' });
  const html = renderToString(
    createElement(ABTestProvider, { client }, createElement(Experiment)),
  );

  expect(html).toBe('null/true');
});
