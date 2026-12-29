// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loadVisitorId } from './visitor.js';

const STORAGE_KEY = 'ab-test:visitor-id';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

test('저장된 값이 없으면 UUID를 만들어 저장한다', () => {
  const visitorId = loadVisitorId();

  expect(visitorId).toMatch(UUID_PATTERN);
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(visitorId);
});

test('저장된 값이 있으면 다시 저장하지 않고 그대로 쓴다', () => {
  const stored = '11111111-2222-4333-8444-555555555555';
  window.localStorage.setItem(STORAGE_KEY, stored);
  const setItem = vi.spyOn(Storage.prototype, 'setItem');

  expect(loadVisitorId()).toBe(stored);
  expect(setItem).not.toHaveBeenCalled();
});

test('저장된 값이 빈 문자열이면 새로 만들어 저장한다', () => {
  window.localStorage.setItem(STORAGE_KEY, '');

  const visitorId = loadVisitorId();

  expect(visitorId).toMatch(UUID_PATTERN);
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(visitorId);
});

test('localStorage에 접근하는 것부터 막혀 있어도 UUID를 돌려준다', () => {
  const getLocalStorage = vi
    .spyOn(window, 'localStorage', 'get')
    .mockImplementation(() => {
      throw new DOMException('막힘', 'SecurityError');
    });

  expect(loadVisitorId()).toMatch(UUID_PATTERN);
  expect(getLocalStorage).toHaveBeenCalled();
});

test('읽기는 되고 쓰기만 막혀 있으면 저장하려던 UUID를 돌려준다', () => {
  const setItem = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new DOMException('가득 참', 'QuotaExceededError');
    });

  const visitorId = loadVisitorId();

  expect(visitorId).toMatch(UUID_PATTERN);
  expect(setItem).toHaveBeenCalledExactlyOnceWith(STORAGE_KEY, visitorId);
  expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
});

test('모듈을 불러올 때는 저장소에 접근하지 않고 loadVisitorId를 부를 때 접근한다', async () => {
  const getLocalStorage = vi.spyOn(window, 'localStorage', 'get');
  vi.resetModules();

  const visitor = await import('./visitor.js');
  expect(getLocalStorage).not.toHaveBeenCalled();

  visitor.loadVisitorId();
  expect(getLocalStorage).toHaveBeenCalled();
});
