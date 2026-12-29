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

  getExperiment(id: string): Promise<Experiment>;

  updateExperiment(
    id: string,
    changes: UpdateExperimentRequest,
  ): Promise<Experiment>;

  startExperiment(id: string): Promise<Experiment>;

  pauseExperiment(id: string): Promise<Experiment>;

  completeExperiment(id: string, winnerVariantKey: string): Promise<Experiment>;
};

export type AssignmentService = {
  getAssignments(request: AssignmentsRequest): Promise<Assignment[]>;
};

export type EventService = {
  collectEvents(request: EventsRequest): Promise<EventsResponse>;
};

export type ResultService = {
  getResults(experimentId: string): Promise<ExperimentResultsResponse>;
};
