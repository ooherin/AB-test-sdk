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

export type ExperimentService = {
  listExperiments(query: ExperimentListQuery): Promise<ExperimentListItem[]>;

  createExperiment(input: CreateExperimentRequest): Promise<Experiment>;

  getExperiment(id: number): Promise<Experiment>;

  updateExperiment(
    id: number,
    changes: UpdateExperimentRequest,
  ): Promise<Experiment>;

  startExperiment(id: number): Promise<Experiment>;

  pauseExperiment(id: number): Promise<Experiment>;

  completeExperiment(id: number, winnerVariantKey: string): Promise<Experiment>;
};

export type AssignmentService = {
  getAssignments(request: AssignmentsRequest): Promise<Assignment[]>;
};

export type EventService = {
  collectEvents(request: EventsRequest): Promise<EventsResponse>;
};

export type ResultService = {
  getResults(experimentId: number): Promise<ExperimentResultsResponse>;
};
