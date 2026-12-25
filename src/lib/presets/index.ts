import type { FloorPlan } from "@/lib/types";
import { RESIDENTIAL_ADU_PRESET } from "./residentialAdu";
import { CORNER_CAFE_PRESET } from "./cornerCafe";
import { OFFICE_REMODEL_PRESET } from "./officeRemodel";

export const PRESETS: FloorPlan[] = [
  RESIDENTIAL_ADU_PRESET,
  CORNER_CAFE_PRESET,
  OFFICE_REMODEL_PRESET,
];

export function getPresetById(id: string): FloorPlan {
  const found = PRESETS.find((p) => p.id === id) ?? RESIDENTIAL_ADU_PRESET;
  return structuredClone(found);
}

export { RESIDENTIAL_ADU_PRESET, CORNER_CAFE_PRESET, OFFICE_REMODEL_PRESET };
