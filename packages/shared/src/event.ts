export type ExposureEvent = {
  eventId: string;
  type: 'exposure';
  experimentKey: string;
  occurredAt: string;
};

export type ConversionEvent = {
  eventId: string;
  type: 'conversion';
  /** 목표 이벤트 이름. 어느 실험의 전환인지는 집계할 때 연결한다. */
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
  /** 형식이 잘못되어 ID를 읽을 수 없으면 null이다. */
  eventId: string | null;
  reason: EventRejectionReason;
};

export type EventsResponse = {
  /** 이미 저장된 이벤트 ID도 성공으로 센다. */
  acceptedCount: number;
  rejected: RejectedEvent[];
};
