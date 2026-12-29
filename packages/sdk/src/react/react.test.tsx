// @vitest-environment jsdom
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ABTestClient } from '../index.js';
import { createABTest } from '../index.js';
import { ABTestProvider, useExperiment } from './index.js';

class FakeIntersectionObserver implements IntersectionObserver {
  static active = new Set<FakeIntersectionObserver>();
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  elements = new Set<Element>();
  callback: IntersectionObserverCallback;
  options: IntersectionObserverInit | undefined;

  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.callback = callback;
    this.options = options;
  }

  observe(element: Element) {
    this.elements.add(element);
    FakeIntersectionObserver.active.add(this);
  }

  unobserve(element: Element) {
    this.elements.delete(element);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  disconnect() {
    this.elements.clear();
    FakeIntersectionObserver.active.delete(this);
  }
}

const showElement = (element: Element, intersectionRatio: number): void => {
  act(() => {
    for (const observer of [...FakeIntersectionObserver.active]) {
      if (!observer.elements.has(element)) continue;

      observer.callback(
        [
          {
            target: element,
            isIntersecting: intersectionRatio > 0,
            intersectionRatio,
            boundingClientRect: element.getBoundingClientRect(),
            intersectionRect: element.getBoundingClientRect(),
            rootBounds: null,
            time: 0,
          },
        ],
        observer,
      );
    }
  });
};

type Deferred = {
  promise: Promise<string | null>;
  resolve: (variantKey: string | null) => void;
};

const createDeferred = (): Deferred => {
  let resolve: Deferred['resolve'] = () => {};
  const promise = new Promise<string | null>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
};

const createFakeClient = () => {
  const responses = new Map<string, Deferred>();

  const getResponse = (experimentKey: string): Deferred => {
    const response = responses.get(experimentKey) ?? createDeferred();
    responses.set(experimentKey, response);

    return response;
  };

  const client = {
    getVisitorId: vi.fn(() => 'visitor'),
    getVariant: vi.fn(
      (experimentKey: string) => getResponse(experimentKey).promise,
    ),
    trackExposure: vi.fn(),
    trackConversion: vi.fn(),
  } satisfies ABTestClient;

  const assign = (experimentKey: string, variantKey: string | null) => {
    return act(async () => getResponse(experimentKey).resolve(variantKey));
  };

  return { client, assign };
};

const Experiment = ({
  experimentKey = 'button',
  isAttached = true,
  elementKey = 'first',
}: {
  experimentKey?: string;
  isAttached?: boolean;
  elementKey?: string;
}) => {
  const { variantKey, isLoading, exposureRef } = useExperiment(experimentKey);

  return (
    <>
      <p data-testid="state">{isLoading ? '로딩' : String(variantKey)}</p>
      {isAttached && (
        <button key={elementKey} ref={exposureRef}>
          예약
        </button>
      )}
    </>
  );
};

const getState = (): string | null => {
  return screen.getByTestId('state').textContent;
};

beforeEach(() => {
  FakeIntersectionObserver.active.clear();
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('할당이 끝날 때까지 로딩 상태를 돌려준다', async () => {
  const { client, assign } = createFakeClient();
  render(<Experiment />, {
    wrapper: ({ children }) => (
      <ABTestProvider client={client}>{children}</ABTestProvider>
    ),
  });
  expect(getState()).toBe('로딩');

  await assign('button', 'b');
  expect(getState()).toBe('b');
});

test('할당 전에 붙은 요소가 50% 이상 보이면 노출을 한 번 기록한다', async () => {
  const { client, assign } = createFakeClient();
  render(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  const button = screen.getByRole('button');
  showElement(button, 1);
  expect(client.trackExposure).not.toHaveBeenCalled();

  await assign('button', 'b');
  showElement(button, 0.49);
  expect(client.trackExposure).not.toHaveBeenCalled();

  showElement(button, 0.5);
  showElement(button, 1);
  expect(client.trackExposure.mock.calls).toEqual([['button']]);
});

test('할당이 끝난 뒤에 붙은 요소도 노출을 기록한다', async () => {
  const { client, assign } = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={client}>
      <Experiment isAttached={false} />
    </ABTestProvider>,
  );
  await assign('button', 'b');
  expect(FakeIntersectionObserver.active.size).toBe(0);

  rerender(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  showElement(screen.getByRole('button'), 1);
  expect(client.trackExposure.mock.calls).toEqual([['button']]);
});

test('그룹이 null이면 요소를 관찰하지 않는다', async () => {
  const { client, assign } = createFakeClient();
  render(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  await assign('button', null);

  expect(getState()).toBe('null');
  expect(FakeIntersectionObserver.active.size).toBe(0);
});

test('실험 키가 바뀌면 늦게 온 이전 응답을 무시한다', async () => {
  const { client, assign } = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={client}>
      <Experiment experimentKey="old" />
    </ABTestProvider>,
  );
  rerender(
    <ABTestProvider client={client}>
      <Experiment experimentKey="new" />
    </ABTestProvider>,
  );
  await assign('new', 'b');
  await assign('old', 'a');
  expect(getState()).toBe('b');

  showElement(screen.getByRole('button'), 1);
  expect(client.trackExposure.mock.calls).toEqual([['new']]);
});

test('실험 키가 바뀌면 이전 관찰을 정리하고 로딩으로 돌아간다', async () => {
  const { client, assign } = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={client}>
      <Experiment experimentKey="old" />
    </ABTestProvider>,
  );
  await assign('old', 'a');
  expect(FakeIntersectionObserver.active.size).toBe(1);

  rerender(
    <ABTestProvider client={client}>
      <Experiment experimentKey="new" />
    </ABTestProvider>,
  );
  expect(getState()).toBe('로딩');
  expect(FakeIntersectionObserver.active.size).toBe(0);
});

test('언마운트하면 관찰을 정리한다', async () => {
  const { client, assign } = createFakeClient();
  const { unmount } = render(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  await assign('button', 'b');
  expect(FakeIntersectionObserver.active.size).toBe(1);

  unmount();
  expect(FakeIntersectionObserver.active.size).toBe(0);
});

test('client가 바뀌면 이전 관찰을 정리하고 새 client로 다시 요청한다', async () => {
  const previous = createFakeClient();
  const next = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={previous.client}>
      <Experiment />
    </ABTestProvider>,
  );
  await previous.assign('button', 'a');
  expect(FakeIntersectionObserver.active.size).toBe(1);

  rerender(
    <ABTestProvider client={next.client}>
      <Experiment />
    </ABTestProvider>,
  );
  expect(getState()).toBe('로딩');
  expect(FakeIntersectionObserver.active.size).toBe(0);
  expect(next.client.getVariant.mock.calls).toEqual([['button']]);

  await next.assign('button', 'b');
  showElement(screen.getByRole('button'), 1);
  expect(getState()).toBe('b');
  expect(previous.client.trackExposure).not.toHaveBeenCalled();
  expect(next.client.trackExposure.mock.calls).toEqual([['button']]);
});

test('client가 바뀌면 이전 client의 늦은 응답을 무시한다', async () => {
  const previous = createFakeClient();
  const next = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={previous.client}>
      <Experiment />
    </ABTestProvider>,
  );
  rerender(
    <ABTestProvider client={next.client}>
      <Experiment />
    </ABTestProvider>,
  );
  await previous.assign('button', 'a');
  expect(getState()).toBe('로딩');

  await next.assign('button', 'b');
  expect(getState()).toBe('b');
});

test('exposureRef는 할당이 끝나거나 실험 키와 client가 바뀌어도 참조가 같다', async () => {
  const previous = createFakeClient();
  const next = createFakeClient();
  let client: ABTestClient = previous.client;
  const { result, rerender } = renderHook(
    ({ experimentKey }) => useExperiment(experimentKey),
    {
      initialProps: { experimentKey: 'old' },
      wrapper: ({ children }: { children: ReactNode }) => (
        <ABTestProvider client={client}>{children}</ABTestProvider>
      ),
    },
  );
  const { exposureRef } = result.current;
  await previous.assign('old', 'a');
  expect(result.current.variantKey).toBe('a');
  expect(result.current.exposureRef).toBe(exposureRef);

  client = next.client;
  rerender({ experimentKey: 'new' });
  await next.assign('new', 'b');
  expect(result.current.variantKey).toBe('b');
  expect(result.current.exposureRef).toBe(exposureRef);
});

test('요소가 교체되면 이전 요소 대신 새 요소를 관찰한다', async () => {
  const { client, assign } = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={client}>
      <Experiment elementKey="first" />
    </ABTestProvider>,
  );
  await assign('button', 'b');
  const previousButton = screen.getByRole('button');

  rerender(
    <ABTestProvider client={client}>
      <Experiment elementKey="second" />
    </ABTestProvider>,
  );
  const button = screen.getByRole('button');
  expect(button).not.toBe(previousButton);
  expect(FakeIntersectionObserver.active.size).toBe(1);

  showElement(previousButton, 1);
  expect(client.trackExposure).not.toHaveBeenCalled();

  showElement(button, 1);
  expect(client.trackExposure.mock.calls).toEqual([['button']]);
});

test('요소가 떨어지면 관찰을 멈추고 다시 붙으면 새로 관찰한다', async () => {
  const { client, assign } = createFakeClient();
  const { rerender } = render(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  await assign('button', 'b');

  rerender(
    <ABTestProvider client={client}>
      <Experiment isAttached={false} />
    </ABTestProvider>,
  );
  expect(FakeIntersectionObserver.active.size).toBe(0);

  rerender(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  expect(FakeIntersectionObserver.active.size).toBe(1);

  showElement(screen.getByRole('button'), 1);
  expect(client.trackExposure.mock.calls).toEqual([['button']]);
});

test('노출을 기록하면 관찰을 끝내고 다시 렌더링해도 관찰하지 않는다', async () => {
  const { client, assign } = createFakeClient();
  const app = () => (
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>
  );
  const { rerender } = render(app());
  await assign('button', 'b');
  const [observer] = FakeIntersectionObserver.active;
  expect(observer?.options?.threshold).toBe(0.5);

  showElement(screen.getByRole('button'), 1);
  expect(client.trackExposure).toHaveBeenCalledTimes(1);
  expect(FakeIntersectionObserver.active.size).toBe(0);

  rerender(app());
  expect(FakeIntersectionObserver.active.size).toBe(0);
});

test('IntersectionObserver가 없는 브라우저에서도 그룹을 돌려준다', async () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  const { client, assign } = createFakeClient();
  render(
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>,
  );
  await assign('button', 'b');

  expect(getState()).toBe('b');
  expect(client.trackExposure).not.toHaveBeenCalled();
});

test('StrictMode에서 실제 클라이언트로 노출을 한 번만 보낸다', async () => {
  const fetchMock = vi.fn<typeof fetch>(async (url) =>
    String(url).endsWith('/assignments')
      ? Response.json({
          assignments: [{ experimentKey: 'button', variantKey: 'b' }],
        })
      : new Response(null, { status: 202 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  const client = createABTest({ apiUrl: 'http://api.test' });
  render(
    <StrictMode>
      <ABTestProvider client={client}>
        <Experiment />
      </ABTestProvider>
    </StrictMode>,
  );
  await vi.waitFor(() => expect(getState()).toBe('b'));
  expect(FakeIntersectionObserver.active.size).toBe(1);
  showElement(screen.getByRole('button'), 1);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), 3000);

  const requests = fetchMock.mock.calls.map(([url, init]) => ({
    path: new URL(String(url)).pathname,
    events: JSON.parse(String(init?.body)).events?.length,
  }));
  expect(requests).toEqual([
    { path: '/assignments', events: undefined },
    { path: '/events', events: 1 },
  ]);
});

test('서버에서 만든 화면과 첫 렌더가 달라지지 않는다', async () => {
  const { client, assign } = createFakeClient();
  const app = (
    <ABTestProvider client={client}>
      <Experiment />
    </ABTestProvider>
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  const onRecoverableError = vi.fn();
  const root = await act(async () =>
    hydrateRoot(container, app, { onRecoverableError }),
  );
  await assign('button', 'b');

  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(container.textContent).toBe('b예약');
  act(() => root.unmount());
});

test('Provider 밖에서 useExperiment를 쓰면 오류를 던진다', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  expect(() => renderHook(() => useExperiment('button'))).toThrow(
    'useExperiment 훅은 <ABTestProvider> 안에서만 쓸 수 있습니다.',
  );
});
