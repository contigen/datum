import { z } from "zod";

export const PointSchema = z.object({
  x: z.number(),
  y: z.number(),
});
export type Point = z.infer<typeof PointSchema>;

export const WallSchema = z.object({
  id: z.string(),
  start: PointSchema,
  end: PointSchema,
  thickness: z.number().positive(),
  isExterior: z.boolean().optional(),
  locked: z.boolean().optional(),
  label: z.string().optional(),
});
export type Wall = z.infer<typeof WallSchema>;

export const DoorTypeSchema = z.enum(["hinged", "pocket", "sliding", "double"]);
export type DoorType = z.infer<typeof DoorTypeSchema>;

export const DoorSchema = z.object({
  id: z.string(),
  wallId: z.string(),
  /** Distance in inches from wall.start to the near jamb of the door */
  offset: z.number().nonnegative(),
  /** Nominal door leaf / opening width in inches */
  width: z.number().positive(),
  type: DoorTypeSchema,
  swingSide: z.union([z.literal(1), z.literal(-1)]),
  isExit: z.boolean().optional(),
  label: z.string().optional(),
});
export type Door = z.infer<typeof DoorSchema>;

export const RoomTypeSchema = z.enum([
  "bathroom",
  "bedroom",
  "kitchen",
  "corridor",
  "living",
  "dining",
  "office",
  "utility",
]);
export type RoomType = z.infer<typeof RoomTypeSchema>;

export const RoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: RoomTypeSchema,
  polygon: z.array(PointSchema).min(3),
  hasEgressWindow: z.boolean().optional(),
});
export type Room = z.infer<typeof RoomSchema>;

export const OccupancyTypeSchema = z.enum(["residential", "commercial"]);
export type OccupancyType = z.infer<typeof OccupancyTypeSchema>;

export const FloorPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  subtitle: z.string().optional(),
  occupancy: OccupancyTypeSchema,
  widthInches: z.number().positive(),
  heightInches: z.number().positive(),
  walls: z.array(WallSchema),
  doors: z.array(DoorSchema),
  rooms: z.array(RoomSchema),
});
export type FloorPlan = z.infer<typeof FloorPlanSchema>;

export const CodeRuleCategorySchema = z.enum([
  "ada",
  "egress",
  "corridor",
  "door",
  "room_area",
]);
export type CodeRuleCategory = z.infer<typeof CodeRuleCategorySchema>;

export const CodeRuleSeveritySchema = z.enum(["critical", "warning"]);
export type CodeRuleSeverity = z.infer<typeof CodeRuleSeveritySchema>;

export const CodeRuleSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  category: CodeRuleCategorySchema,
  thresholdInches: z.number().nonnegative(),
  appliesTo: z.array(z.string()),
  severity: CodeRuleSeveritySchema,
  description: z.string(),
  source: z.enum(["default", "ai_compiled"]),
  enabled: z.boolean().optional(),
});
export type CodeRule = z.infer<typeof CodeRuleSchema>;

export const PlanPatchSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("move_wall"),
    wallId: z.string(),
    dx: z.number(),
    dy: z.number(),
  }),
  z.object({
    type: z.literal("update_door"),
    doorId: z.string(),
    patch: z.object({
      width: z.number().positive().optional(),
      type: DoorTypeSchema.optional(),
      swingSide: z.union([z.literal(1), z.literal(-1)]).optional(),
    }),
  }),
  z.object({
    type: z.literal("toggle_egress_window"),
    roomId: z.string(),
    hasEgressWindow: z.boolean(),
  }),
]);
export type PlanPatch = z.infer<typeof PlanPatchSchema>;

export type ViolationOverlayGeometry =
  | {
      type: "circle";
      center: Point;
      actualRadius: number;
      requiredRadius: number;
    }
  | {
      type: "segment";
      from: Point;
      to: Point;
      label?: string;
    }
  | {
      type: "arc";
      center: Point;
      radius: number;
      startAngle: number;
      endAngle: number;
      collisionPoint?: Point;
    }
  | {
      type: "path";
      points: Point[];
      lengthInches: number;
      maxInches: number;
    }
  | {
      type: "point";
      position: Point;
    };

export interface Violation {
  id: string;
  ruleId: string;
  code: string;
  title: string;
  category: CodeRuleCategory;
  severity: CodeRuleSeverity;
  entityId: string;
  entityName: string;
  measuredValue: number;
  requiredValue: number;
  unit: "in" | "ft" | "sqft" | "bool";
  message: string;
  focusPoint: Point;
  geometry: ViolationOverlayGeometry;
  suggestedPatch?: PlanPatch;
}

export interface AdaCircleResult {
  roomId: string;
  roomName: string;
  center: Point;
  actualRadius: number;
  requiredRadius: number;
  compliant: boolean;
}

export interface EgressPathResult {
  roomId: string;
  roomName: string;
  points: Point[];
  lengthInches: number;
  maxInches: number;
  compliant: boolean;
}

export interface DoorGeometryInfo {
  doorId: string;
  wallId: string;
  jambStart: Point;
  jambEnd: Point;
  hingePoint: Point;
  leafEndOpen: Point;
  clearWidthInches: number;
  swingArcPoints: Point[];
  hasSwingCollision: boolean;
  collisionPoint?: Point;
}

export interface AuditReport {
  score: number;
  criticalCount: number;
  warningCount: number;
  passedChecks: number;
  totalChecks: number;
  computeTimeMs: number;
  violations: Violation[];
  adaCircles: AdaCircleResult[];
  egressPaths: EgressPathResult[];
  doorGeometries: DoorGeometryInfo[];
}

export interface LayerVisibility {
  grid: boolean;
  fixtures: boolean;
  dimensions: boolean;
  adaCircles: boolean;
  egressPaths: boolean;
  doorSwings: boolean;
}

export type ToolMode = "select" | "measure";

export interface RemediationOption {
  id: string;
  title: string;
  estimatedCost: string;
  rationale: string;
  impactSummary: string;
  autoApplyPatch: PlanPatch;
}

export interface RemediationPlan {
  violationId: string;
  demoMode?: boolean;
  options: RemediationOption[];
}
