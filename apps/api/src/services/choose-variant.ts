import { createHash } from 'node:crypto';

const TOTAL_RATIO = 10_000;

/** 같은 값에는 항상 같은 0~9999 사이 정수를 돌려준다. */
const getBucket = (value: string): number => {
  const hash = createHash('sha256').update(value).digest();

  return hash.readUIntBE(0, 6) % TOTAL_RATIO;
};

/**
 * 방문자의 그룹을 정한다. 실험에 참여하지 않으면 null이다.
 * 참여 여부가 그룹 비율에 영향을 주지 않도록 두 값을 따로 계산한다.
 */
export const chooseVariant = <T extends { weight: number }>(
  visitorId: string,
  experiment: { key: string; trafficRatio: number; variants: T[] },
): T | null => {
  const { key, trafficRatio, variants } = experiment;
  if (getBucket(`traffic:${key}:${visitorId}`) >= trafficRatio) return null;

  const bucket = getBucket(`variant:${key}:${visitorId}`);
  let weightSum = 0;

  for (const variant of variants) {
    weightSum += variant.weight;
    if (bucket < weightSum) return variant;
  }

  return null;
};
