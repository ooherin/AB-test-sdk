export type AssignmentsRequest = {
  visitorId: string;
  experimentKeys: string[];
};

export type Assignment = {
  experimentKey: string;
  /** null이면 배정된 그룹이 없으므로 기준 그룹 화면을 보여 준다. */
  variantKey: string | null;
};

export type AssignmentsResponse = { assignments: Assignment[] };
