import { create } from "zustand";
import { temporal } from "zundo";
import type {
  CodeRule,
  FloorPlan,
  LayerVisibility,
  PlanPatch,
  Point,
  ToolMode,
} from "@/lib/types";
import { getPresetById, RESIDENTIAL_ADU_PRESET } from "@/lib/presets";
import { DEFAULT_CODE_RULES } from "@/lib/rules/defaultRules";
import { applyPlanPatch, applyPlanPatches } from "@/lib/geometry/patches";

export interface MeasurementLine {
  start: Point;
  end: Point;
}

export type CanvasTheme = "dark" | "paper";

export interface ActionToast {
  message: string;
  canUndo?: boolean;
  nonce: number;
}

interface DatumState {
  // Tracked by zundo temporal history
  plan: FloorPlan;
  rules: CodeRule[];

  // UI & Viewport state (excluded from undo/redo)
  activePresetId: string;
  tool: ToolMode;
  canvasTheme: CanvasTheme;
  snapInches: 1 | 6;
  layers: LayerVisibility;
  selectedWallId: string | null;
  selectedDoorId: string | null;
  selectedViolationId: string | null;
  activeInspectorTab: "violations" | "rules" | "copilot";
  focusTarget: { point: Point; nonce: number } | null;
  fitViewNonce: number;
  measurement: MeasurementLine | null;
  demoModeNotice: boolean;
  actionToast: ActionToast | null;

  // Plan & rule mutations
  loadPreset: (presetId: string) => void;
  setPlan: (plan: FloorPlan) => void;
  resetPreset: () => void;
  applyPatch: (patch: PlanPatch, toastLabel?: string) => void;
  applyPatches: (patches: PlanPatch[], toastLabel?: string) => void;
  toggleRule: (ruleId: string) => void;
  addCompiledRules: (newRules: CodeRule[]) => void;
  removeRule: (ruleId: string) => void;

  // UI mutations
  setTool: (tool: ToolMode) => void;
  setCanvasTheme: (theme: CanvasTheme) => void;
  toggleCanvasTheme: () => void;
  setSnapInches: (snap: 1 | 6) => void;
  toggleLayer: (layer: keyof LayerVisibility) => void;
  selectWall: (wallId: string | null) => void;
  selectDoor: (doorId: string | null) => void;
  selectViolation: (violationId: string | null, focusPoint?: Point) => void;
  setActiveInspectorTab: (tab: "violations" | "rules" | "copilot") => void;
  triggerFitView: () => void;
  setMeasurement: (m: MeasurementLine | null) => void;
  setDemoModeNotice: (flag: boolean) => void;
  showToast: (message: string, canUndo?: boolean) => void;
  dismissToast: () => void;
}

function describePatch(patch: PlanPatch, plan: FloorPlan): string {
  if (patch.type === "move_wall") {
    const w = plan.walls.find((x) => x.id === patch.wallId);
    const d = Math.abs(patch.dx || patch.dy);
    const dir =
      patch.dx > 0
        ? "east"
        : patch.dx < 0
        ? "west"
        : patch.dy > 0
        ? "south"
        : "north";
    return `Moved ${w?.label ?? "partition"} ${d}" ${dir}`;
  }
  if (patch.type === "update_door") {
    const door = plan.doors.find((x) => x.id === patch.doorId);
    const parts: string[] = [];
    if (patch.patch.width) parts.push(`${patch.patch.width}" wide`);
    if (patch.patch.type) parts.push(patch.patch.type);
    if (patch.patch.swingSide) parts.push("flipped swing");
    return `Updated ${door?.label ?? "door"} (${parts.join(", ")})`;
  }
  if (patch.type === "toggle_egress_window") {
    const room = plan.rooms.find((x) => x.id === patch.roomId);
    return `${patch.hasEgressWindow ? "Added" : "Removed"} egress window in ${room?.name ?? "room"}`;
  }
  return "Updated floor plan";
}

export const useDatumStore = create<DatumState>()(
  temporal(
    (set, get) => ({
      plan: structuredClone(RESIDENTIAL_ADU_PRESET),
      rules: structuredClone(DEFAULT_CODE_RULES),

      activePresetId: RESIDENTIAL_ADU_PRESET.id,
      tool: "select",
      canvasTheme: "paper",
      snapInches: 1,
      layers: {
        grid: true,
        fixtures: true,
        dimensions: true,
        adaCircles: true,
        egressPaths: true,
        doorSwings: true,
      },
      selectedWallId: null,
      selectedDoorId: null,
      selectedViolationId: null,
      activeInspectorTab: "violations",
      focusTarget: null,
      fitViewNonce: 0,
      measurement: null,
      demoModeNotice: false,
      actionToast: null,

      loadPreset: (presetId) => {
        const nextPlan = getPresetById(presetId);
        set({
          plan: nextPlan,
          activePresetId: nextPlan.id,
          selectedWallId: null,
          selectedDoorId: null,
          selectedViolationId: null,
          measurement: null,
          fitViewNonce: get().fitViewNonce + 1,
        });
      },

      setPlan: (plan) => {
        set({
          plan,
          activePresetId: plan.id,
          selectedWallId: null,
          selectedDoorId: null,
          selectedViolationId: null,
          measurement: null,
          fitViewNonce: get().fitViewNonce + 1,
        });
      },

      resetPreset: () => {
        const currentId = get().activePresetId;
        const fresh = getPresetById(currentId);
        set((state) => ({
          plan: fresh,
          selectedWallId: null,
          selectedDoorId: null,
          selectedViolationId: null,
          measurement: null,
          fitViewNonce: state.fitViewNonce + 1,
          actionToast: {
            message: `Reset ${fresh.name} to baseline`,
            canUndo: true,
            nonce: (state.actionToast?.nonce ?? 0) + 1,
          },
        }));
      },

      applyPatch: (patch, toastLabel) => {
        set((state) => {
          const msg = toastLabel ?? describePatch(patch, state.plan);
          return {
            plan: applyPlanPatch(state.plan, patch),
            actionToast: {
              message: msg,
              canUndo: true,
              nonce: (state.actionToast?.nonce ?? 0) + 1,
            },
          };
        });
      },

      applyPatches: (patches, toastLabel) => {
        if (patches.length === 0) return;
        set((state) => ({
          plan: applyPlanPatches(state.plan, patches),
          actionToast: {
            message:
              toastLabel ??
              `Applied ${patches.length} remediation change${patches.length === 1 ? "" : "s"}`,
            canUndo: true,
            nonce: (state.actionToast?.nonce ?? 0) + 1,
          },
        }));
      },

      toggleRule: (ruleId) => {
        set((state) => ({
          rules: state.rules.map((r) =>
            r.id === ruleId ? { ...r, enabled: !(r.enabled ?? true) } : r
          ),
        }));
      },

      addCompiledRules: (newRules) => {
        set((state) => {
          const existingIds = new Set(state.rules.map((r) => r.id));
          const deduped = newRules.map((r, idx) => ({
            ...r,
            id: existingIds.has(r.id) ? `${r.id}-${Date.now()}-${idx}` : r.id,
            source: "ai_compiled" as const,
            enabled: true,
          }));
          return {
            rules: [...deduped, ...state.rules],
            actionToast: {
              message: `Activated ${deduped.length} compiled rule${deduped.length === 1 ? "" : "s"}`,
              canUndo: true,
              nonce: (state.actionToast?.nonce ?? 0) + 1,
            },
          };
        });
      },

      removeRule: (ruleId) => {
        set((state) => ({
          rules: state.rules.filter((r) => r.id !== ruleId),
        }));
      },

      setTool: (tool) => set({ tool }),
      setCanvasTheme: (canvasTheme) => set({ canvasTheme }),
      toggleCanvasTheme: () =>
        set((state) => ({
          canvasTheme: state.canvasTheme === "dark" ? "paper" : "dark",
        })),
      setSnapInches: (snapInches) => set({ snapInches }),
      toggleLayer: (layer) =>
        set((state) => ({
          layers: {
            ...state.layers,
            [layer]: !state.layers[layer],
          },
        })),
      selectWall: (wallId) =>
        set({
          selectedWallId: wallId,
          selectedDoorId: null,
        }),
      selectDoor: (doorId) =>
        set({
          selectedDoorId: doorId,
          selectedWallId: null,
        }),
      selectViolation: (violationId, focusPoint) =>
        set((state) => ({
          selectedViolationId: violationId,
          focusTarget: focusPoint
            ? { point: focusPoint, nonce: (state.focusTarget?.nonce ?? 0) + 1 }
            : state.focusTarget,
        })),
      setActiveInspectorTab: (activeInspectorTab) => set({ activeInspectorTab }),
      triggerFitView: () =>
        set((state) => ({ fitViewNonce: state.fitViewNonce + 1 })),
      setMeasurement: (measurement) => set({ measurement }),
      setDemoModeNotice: (demoModeNotice) => set({ demoModeNotice }),
      showToast: (message, canUndo = false) =>
        set((state) => ({
          actionToast: {
            message,
            canUndo,
            nonce: (state.actionToast?.nonce ?? 0) + 1,
          },
        })),
      dismissToast: () => set({ actionToast: null }),
    }),
    {
      partialize: (state) => ({
        plan: state.plan,
        rules: state.rules,
      }),
      limit: 60,
    }
  )
);
