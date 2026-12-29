import { createUuid } from './uuid.js';

const STORAGE_KEY = 'ab-test:visitor-id';

export function loadVisitorId(): string {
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
    return visitorId;
  }

  return visitorId;
}
