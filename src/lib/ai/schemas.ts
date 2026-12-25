import { z } from "zod";
import {
  CodeRuleCategorySchema,
  CodeRuleSeveritySchema,
  DoorTypeSchema,
  OccupancyTypeSchema,
  PlanPatchSchema,
  PointSchema,
  RoomTypeSchema,
  type PlanPatch,
} from "@/lib/types";

export const CompiledRuleItemSchema = z.object({
  id: z.string().describe("Kebab-case unique identifier, e.g. muni-corridor-42"),
  code: z.string().describe("Exact code or ordinance section citation, e.g. SFBC §1020.2.1"),
  title: z.string().describe("Concise engineering title"),
  category: CodeRuleCategorySchema,
  thresholdInches: z
    .number()
    .nonnegative()
    .describe(
      "Numeric threshold in inches (or square feet for room_area; 1 for boolean egress window requirement)"
    ),
  appliesTo: z
    .array(z.string())
    .describe(
      'Room types or scopes such as ["corridor"], ["bathroom"], ["all_doors"], ["bedroom"], ["residential"], ["commercial"]'
    ),
  severity: CodeRuleSeveritySchema,
  description: z.string().describe("Short technical description of the requirement"),
});

export const CompiledRulesSchema = z.object({
  summary: z.string().describe("Brief summary of compiled ordinance requirements"),
  rules: z.array(CompiledRuleItemSchema).min(1),
});

/**
 * Flat strict-JSON-Schema-compatible patch representation (zero `oneOf`/`anyOf`)
 * for Meta Muse AI / OpenAI strict structured outputs.
 */
export const FlatPlanPatchSchema = z.object({
  type: z.enum(["move_wall", "update_door", "toggle_egress_window"]),
  wallId: z.string().nullable().describe("Required when type is move_wall"),
  dx: z.number().nullable().describe("Horizontal delta in inches for vertical walls"),
  dy: z.number().nullable().describe("Vertical delta in inches for horizontal walls"),
  doorId: z.string().nullable().describe("Required when type is update_door"),
  doorWidth: z.number().nullable().describe("New nominal door width in inches"),
  doorType: DoorTypeSchema.nullable().describe("New door type: hinged, pocket, sliding, or double"),
  swingSide: z.number().int().nullable().describe("1 or -1 for hinged door swing side"),
  roomId: z.string().nullable().describe("Required when type is toggle_egress_window"),
  hasEgressWindow: z.boolean().nullable().describe("Required when type is toggle_egress_window"),
});

export type FlatPlanPatch = z.infer<typeof FlatPlanPatchSchema>;

export function flatPatchToPlanPatch(flat: FlatPlanPatch): PlanPatch | null {
  if (flat.type === "move_wall" && flat.wallId) {
    return {
      type: "move_wall",
      wallId: flat.wallId,
      dx: flat.dx ?? 0,
      dy: flat.dy ?? 0,
    };
  }
  if (flat.type === "update_door" && flat.doorId) {
    const patch: {
      width?: number;
      type?: z.infer<typeof DoorTypeSchema>;
      swingSide?: 1 | -1;
    } = {};
    if (flat.doorWidth && flat.doorWidth > 0) patch.width = flat.doorWidth;
    if (flat.doorType) patch.type = flat.doorType;
    if (flat.swingSide === 1 || flat.swingSide === -1) {
      patch.swingSide = flat.swingSide;
    }
    return {
      type: "update_door",
      doorId: flat.doorId,
      patch,
    };
  }
  if (flat.type === "toggle_egress_window" && flat.roomId) {
    return {
      type: "toggle_egress_window",
      roomId: flat.roomId,
      hasEgressWindow: flat.hasEgressWindow ?? true,
    };
  }
  return null;
}

export const RemediationOptionAiSchema = z.object({
  id: z.string(),
  title: z.string().describe("Short architectural fix title"),
  estimatedCost: z.string().describe('Cost range string, e.g. "$450 – $900"'),
  rationale: z.string().describe("Why this remediation achieves code compliance"),
  impactSummary: z.string().describe("Exact geometric or demolition impact"),
  autoApplyPatch: FlatPlanPatchSchema,
});

export const RemediationSchema = z.object({
  options: z.array(RemediationOptionAiSchema).min(1).max(3),
});

/** Strict JSON-Schema-safe Wall, Door, Room & FloorPlan schemas (zero `optional()`, zero `oneOf`) */
const AiWallSchema = z.object({
  id: z.string(),
  start: PointSchema,
  end: PointSchema,
  thickness: z.number().positive(),
  isExterior: z.boolean().nullable(),
  locked: z.boolean().nullable(),
  label: z.string().nullable(),
});

const AiDoorSchema = z.object({
  id: z.string(),
  wallId: z.string(),
  offset: z.number().nonnegative(),
  width: z.number().positive(),
  type: DoorTypeSchema,
  swingSide: z.number().int().describe("1 or -1"),
  isExit: z.boolean().nullable(),
  label: z.string().nullable(),
});

const AiRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: RoomTypeSchema,
  polygon: z.array(PointSchema).min(3),
  hasEgressWindow: z.boolean().nullable(),
});

export const ParsedPlanSchema = z.object({
  confidenceNote: z.string(),
  plan: z.object({
    id: z.string(),
    name: z.string(),
    subtitle: z.string().nullable(),
    occupancy: OccupancyTypeSchema,
    widthInches: z.number().positive(),
    heightInches: z.number().positive(),
    walls: z.array(AiWallSchema),
    doors: z.array(AiDoorSchema),
    rooms: z.array(AiRoomSchema),
  }),
});

export const ProposePatchesToolInputSchema = z.object({
  summary: z.string().describe("High-level summary of the multi-step architectural remediation"),
  estimatedTotalCost: z.string().describe('Combined cost estimate, e.g. "$2,400 – $4,100"'),
  patches: z
    .array(
      z.object({
        label: z.string().describe("Human-readable step description"),
        patch: PlanPatchSchema,
      })
    )
    .min(1),
});
