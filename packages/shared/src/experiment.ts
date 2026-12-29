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

export type CreateExperimentRequest = {
  key: string;
  name: string;
  hypothesis: string;
  /** 전체 방문자 중 실험에 참여할 비율. 만분율 정수이며 5000은 50%다. */
  trafficRatio: number;
  goalEventName: string | null;
  targetSampleSize: number | null;
  variants: Variant[];
};

export type UpdateExperimentRequest = Partial<
  Omit<CreateExperimentRequest, 'key'>
>;

export type CompleteExperimentRequest = { winnerVariantKey: string };

export type ExperimentListQuery = {
  status?: ExperimentStatus;
  search?: string;
};

export type Experiment = CreateExperimentRequest & {
  id: string;
  status: ExperimentStatus;
  winnerVariantKey: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type ExperimentListItem = Pick<
  Experiment,
  'id' | 'key' | 'name' | 'status' | 'createdAt'
> & { exposureCount: number };

export type ExperimentListResponse = { experiments: ExperimentListItem[] };
