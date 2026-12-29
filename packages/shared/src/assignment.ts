export type AssignmentsRequest = {
  visitorId: string;
  experimentKeys: string[];
};

export type Assignment = {
  experimentKey: string;
  variantKey: string | null;
};

export type AssignmentsResponse = { assignments: Assignment[] };
