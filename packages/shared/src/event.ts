export type ExposureEvent = {
  eventId: string;
  type: 'exposure';
  experimentKey: string;
  occurredAt: string;
};

export type ConversionEvent = {
  eventId: string;
  type: 'conversion';
  name: string;
  occurredAt: string;
};

export type TrackingEvent = ExposureEvent | ConversionEvent;

export type EventsRequest = {
  visitorId: string;
  events: TrackingEvent[];
};

export type EventRejectionReason =
  | 'INVALID_EVENT'
  | 'EXPERIMENT_NOT_FOUND'
  | 'EXPERIMENT_NOT_RUNNING'
  | 'NOT_ASSIGNED';

export type RejectedEvent = {
  eventId: string | null;
  reason: EventRejectionReason;
};

export type EventsResponse = {
  acceptedCount: number;
  rejected: RejectedEvent[];
};
