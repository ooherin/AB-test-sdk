export type VariantResult = {
  variantKey: string;
  /** 노출된 고유 방문자 수. */
  exposureCount: number;
  /** 첫 노출 이후 목표 행동을 한 고유 방문자 수. */
  conversionCount: number;
  /** 0~1 사이 값. 노출이 0이면 null이다. */
  conversionRate: number | null;
  /** 0.1은 기준 그룹보다 10% 높다는 뜻이다. 기준 그룹이거나 계산할 수 없으면 null이다. */
  uplift: number | null;
  /** 기준 그룹과 비교한 양측 p값. 기준 그룹이거나 계산할 수 없으면 null이다. */
  pValue: number | null;
  /** p값이 0.05를 비교 횟수로 나눈 값보다 작은지. p값이 null이면 null이다. */
  isSignificant: boolean | null;
};

export type DailyResult = {
  /** 한국 시간 기준 날짜. 예: 2026-12-29 */
  date: string;
  variantKey: string;
  exposureCount: number;
  conversionCount: number;
};

export type ExperimentResultsResponse = {
  /** 모든 그룹이 목표 표본 수를 채웠는지. false면 화면에 유의성 판정을 표시하지 않는다. */
  isTargetSampleReached: boolean;
  variants: VariantResult[];
  daily: DailyResult[];
};
