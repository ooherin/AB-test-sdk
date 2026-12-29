export const EXPERIMENT_STATUSES = [
  'draft',
  'running',
  'paused',
  'completed',
] as const;

export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

export type Variant = {
  key: string;
  name: string;
  isControl: boolean;
  /** 참여자 중 이 그룹에 배정할 비율. 만분율 정수이며 3334는 33.34%다. */
  ratio: number;
};

/** 초안은 아직 정하지 않은 항목을 null이나 빈 배열로 저장할 수 있다. */
export type CreateExperimentRequest = {
  /** 생성한 뒤에는 바꿀 수 없다. */
  key: string;
  name: string;
  hypothesis: string;
  /** 전체 방문자 중 실험에 참여할 비율. 만분율 정수이며 5000은 50%다. */
  trafficRatio: number;
  goalEventName: string | null;
  /** 유의성을 판정하기 전에 그룹마다 채워야 하는 노출 수. */
  targetSampleSize: number | null;
  variants: Variant[];
};

/** 보낸 항목만 바꾼다. */
export type UpdateExperimentRequest = Partial<
  Omit<CreateExperimentRequest, 'key'>
>;

export type CompleteExperimentRequest = { winnerVariantKey: string };

export type ExperimentListQuery = {
  status?: ExperimentStatus;
  /** 이름이나 키에 포함된 글자. */
  search?: string;
};

/** 시각은 모두 UTC ISO 8601 문자열이다. */
export type Experiment = CreateExperimentRequest & {
  id: string;
  status: ExperimentStatus;
  winnerVariantKey: string | null;
  createdAt: string;
  /** 처음 활성화한 시각. 재개해도 바뀌지 않는다. */
  startedAt: string | null;
  completedAt: string | null;
};

export type ExperimentListItem = Pick<
  Experiment,
  'id' | 'key' | 'name' | 'status' | 'createdAt'
> & { exposureCount: number };

export type ExperimentListResponse = { experiments: ExperimentListItem[] };
