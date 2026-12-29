import type {
  Assignment,
  AssignmentsRequest,
  CreateExperimentRequest,
  EventsRequest,
  EventsResponse,
  Experiment,
  ExperimentListItem,
  ExperimentListQuery,
  ExperimentResultsResponse,
  UpdateExperimentRequest,
} from '@ab-test/shared';

/**
 * 요청의 형식은 라우터가 검사한 뒤 넘긴다.
 * 저장된 데이터를 봐야 알 수 있는 규칙은 서비스가 검사하고, 어기면 ServiceError를 던진다.
 * id를 받는 함수는 실험이 없으면 NOT_FOUND를 던진다.
 */
export type ExperimentService = {
  listExperiments(query: ExperimentListQuery): Promise<ExperimentListItem[]>;

  /** 초안으로 저장한다. 같은 키가 있으면 DUPLICATE_KEY. */
  createExperiment(input: CreateExperimentRequest): Promise<Experiment>;

  getExperiment(id: string): Promise<Experiment>;

  /** 현재 상태에서 바꿀 수 없는 항목이 있으면 아무것도 바꾸지 않고 FIELD_LOCKED. */
  updateExperiment(
    id: string,
    changes: UpdateExperimentRequest,
  ): Promise<Experiment>;

  /** 초안은 활성화하고 중단된 실험은 재개한다. 활성화 조건을 채우지 못했으면 INVALID_TRANSITION. */
  startExperiment(id: string): Promise<Experiment>;

  /** 실행 중이 아니면 INVALID_TRANSITION. */
  pauseExperiment(id: string): Promise<Experiment>;

  /** 승리 그룹이 이 실험의 그룹이 아니면 VALIDATION_ERROR, 종료할 수 없는 상태면 INVALID_TRANSITION. */
  completeExperiment(id: string, winnerVariantKey: string): Promise<Experiment>;
};

export type AssignmentService = {
  /** 요청한 실험 키마다 하나씩 돌려준다. 없는 실험도 오류 없이 variantKey를 null로 준다. */
  getAssignments(request: AssignmentsRequest): Promise<Assignment[]>;
};

export type EventService = {
  /** 저장할 수 없는 이벤트는 사유와 함께 돌려주고 나머지는 저장한다. */
  collectEvents(request: EventsRequest): Promise<EventsResponse>;
};

export type ResultService = {
  /** 실험이 없으면 NOT_FOUND. */
  getResults(experimentId: string): Promise<ExperimentResultsResponse>;
};
