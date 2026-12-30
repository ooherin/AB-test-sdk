import { expect, test } from 'vitest';
import { chooseVariant } from './choose-variant.js';

const VISITOR_COUNT = 20_000;

const experiment = {
  key: 'reserve-button-copy',
  trafficRatio: 10_000,
  variants: [
    { key: 'control', weight: 7000 },
    { key: 'treatment', weight: 3000 },
  ],
};

const chooseForMany = (target: typeof experiment) => {
  return Array.from(
    { length: VISITOR_COUNT },
    (_, index) => chooseVariant(`visitor-${index}`, target)?.key ?? null,
  );
};

const getRatio = (
  variantKeys: (string | null)[],
  variantKey: string | null,
): number => {
  return (
    variantKeys.filter((key) => key === variantKey).length / variantKeys.length
  );
};

test('같은 방문자는 항상 같은 그룹을 받는다', () => {
  expect(chooseForMany(experiment)).toEqual(chooseForMany(experiment));
});

test('그룹 비율대로 나눈다', () => {
  const variantKeys = chooseForMany(experiment);

  expect(getRatio(variantKeys, 'control')).toBeCloseTo(0.7, 1);
  expect(getRatio(variantKeys, 'treatment')).toBeCloseTo(0.3, 1);
  expect(getRatio(variantKeys, null)).toBe(0);
});

test('참여 비율만큼만 참여시키고, 참여자 안의 그룹 비율은 유지한다', () => {
  const variantKeys = chooseForMany({ ...experiment, trafficRatio: 2000 });
  const participants = variantKeys.filter((key) => key !== null);

  expect(participants.length / VISITOR_COUNT).toBeCloseTo(0.2, 1);
  expect(getRatio(participants, 'control')).toBeCloseTo(0.7, 1);
});

test('실험이 다르면 그룹을 서로 상관없이 정한다', () => {
  const first = chooseForMany(experiment);
  const second = chooseForMany({ ...experiment, key: 'other-experiment' });
  const secondOfTreatment = second.filter(
    (_, index) => first[index] === 'treatment',
  );

  expect(getRatio(secondOfTreatment, 'treatment')).toBeCloseTo(0.3, 1);
});
