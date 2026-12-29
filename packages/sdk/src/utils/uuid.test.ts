import { afterEach, expect, test, vi } from 'vitest';
import { createUuid } from './uuid.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const stubRandomBytes = (getByte: (index: number) => number): void => {
  vi.stubGlobal('crypto', {
    getRandomValues: (bytes: Uint8Array) =>
      bytes.map((_byte, index) => getByte(index)),
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test('crypto.randomUUID가 있으면 그 값을 쓴다', () => {
  const uuid = '11111111-2222-4333-8444-555555555555';
  const getRandomValues = vi.fn();
  vi.stubGlobal('crypto', { randomUUID: () => uuid, getRandomValues });

  expect(createUuid()).toBe(uuid);
  expect(getRandomValues).not.toHaveBeenCalled();
});

test('crypto.randomUUID가 없으면 난수 바이트를 순서대로 쓰고 한 자리 값은 0으로 채운다', () => {
  stubRandomBytes((index) => index);

  expect(createUuid()).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
});

test('crypto.randomUUID가 없을 때 어떤 난수 바이트든 버전은 4, variant는 8~b다', () => {
  for (let byte = 0; byte < 256; byte += 1) {
    stubRandomBytes(() => byte);

    expect(createUuid()).toMatch(UUID_PATTERN);
  }
});

test('crypto.randomUUID가 없어도 부를 때마다 다른 값을 만든다', () => {
  const { crypto } = globalThis;
  vi.stubGlobal('crypto', {
    getRandomValues: (bytes: Uint8Array<ArrayBuffer>) =>
      crypto.getRandomValues(bytes),
  });

  const uuids = Array.from({ length: 100 }, createUuid);

  expect(new Set(uuids).size).toBe(100);
});
