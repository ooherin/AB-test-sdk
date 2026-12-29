import { createUuid } from './utils/uuid.js';

const STORAGE_KEY = 'ab-test:visitor-id';

export const loadVisitorId = (): string => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
  } catch {
    return createUuid();
  }

  const visitorId = createUuid();
  try {
    window.localStorage.setItem(STORAGE_KEY, visitorId);
  } catch {
    // 저장할 수 없으면 이번 방문에서만 쓴다
  }

  return visitorId;
};
