export type PlannerSelection =
  | { type: "stop"; id: string }
  | { type: "leg"; id: string }
  | { type: "place"; id: string };

export type PickMode = "stop" | "place" | null;
