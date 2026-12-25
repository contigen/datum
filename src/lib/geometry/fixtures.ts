import type { FloorPlan, Room } from "@/lib/types";
import { polygonBoundingBox } from "./utils";

export interface WindowOpening {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isEgress?: boolean;
}

/**
 * Generates realistic exterior architectural window openings along exterior walls,
 * avoiding door openings and exterior corners.
 */
export function computeExteriorWindows(plan: FloorPlan): WindowOpening[] {
  const windows: WindowOpening[] = [];
  const w = plan.widthInches;
  const h = plan.heightInches;

  // Check if any exterior wall segment near a point has a door
  const hasDoorNear = (wallId: string, startOff: number, endOff: number) =>
    plan.doors.some(
      (d) =>
        d.wallId === wallId &&
        !(d.offset + d.width + 12 < startOff || d.offset - 12 > endOff)
    );

  // Add tasteful architectural glazing windows per room bordering exterior walls
  for (const room of plan.rooms) {
    if (room.type === "corridor" || room.type === "utility") continue;
    const bbox = polygonBoundingBox(room.polygon);
    const midX = (bbox.minX + bbox.maxX) / 2;
    const midY = (bbox.minY + bbox.maxY) / 2;

    // North exterior edge (y === 0)
    if (bbox.minY <= 1 && bbox.width >= 48) {
      const span = Math.min(room.type === "bathroom" ? 26 : 56, bbox.width - 28);
      const northWall = plan.walls.find(
        (wl) => wl.isExterior && wl.start.y === 0 && wl.end.y === 0
      );
      if (span >= 22 && (!northWall || !hasDoorNear(northWall.id, midX - span / 2, midX + span / 2))) {
        windows.push({
          id: `win-n-${room.id}`,
          x1: midX - span / 2,
          y1: 0,
          x2: midX + span / 2,
          y2: 0,
        });
      }
    }

    // South exterior edge (y === h)
    if (bbox.maxY >= h - 1 && bbox.width >= 54) {
      const span = Math.min(room.type === "bedroom" ? 44 : 60, bbox.width - 30);
      const southWall = plan.walls.find(
        (wl) => wl.isExterior && wl.start.y === h && wl.end.y === h
      );
      const xStart = midX - span / 2;
      const xEnd = midX + span / 2;
      if (span >= 24 && (!southWall || !hasDoorNear(southWall.id, w - xEnd, w - xStart))) {
        windows.push({
          id: `win-s-${room.id}`,
          x1: xStart,
          y1: h,
          x2: xEnd,
          y2: h,
          isEgress: room.type === "bedroom" && Boolean(room.hasEgressWindow),
        });
      }
    }

    // West exterior edge (x === 0) for living/dining/office/bedroom
    if (
      bbox.minX <= 1 &&
      bbox.height >= 72 &&
      room.type !== "bathroom" &&
      room.type !== "kitchen"
    ) {
      const span = Math.min(54, bbox.height - 36);
      const westWall = plan.walls.find(
        (wl) => wl.isExterior && wl.start.x === 0 && wl.end.x === 0
      );
      const yStart = midY - span / 2;
      const yEnd = midY + span / 2;
      if (span >= 28 && (!westWall || !hasDoorNear(westWall.id, h - yEnd, h - yStart))) {
        windows.push({
          id: `win-w-${room.id}`,
          x1: 0,
          y1: yStart,
          x2: 0,
          y2: yEnd,
        });
      }
    }

    // East exterior edge (x === w) for kitchen/office
    if (
      bbox.maxX >= w - 1 &&
      bbox.height >= 72 &&
      (room.type === "kitchen" || room.type === "office")
    ) {
      const span = Math.min(48, bbox.height - 36);
      const eastWall = plan.walls.find(
        (wl) => wl.isExterior && wl.start.x === w && wl.end.x === w
      );
      const yStart = midY - span / 2;
      const yEnd = midY + span / 2;
      if (span >= 24 && (!eastWall || !hasDoorNear(eastWall.id, yStart, yEnd))) {
        windows.push({
          id: `win-e-${room.id}`,
          x1: w,
          y1: yStart,
          x2: w,
          y2: yEnd,
        });
      }
    }
  }

  return windows;
}

export interface RoomDimensionBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function getRoomBox(room: Room): RoomDimensionBox {
  const b = polygonBoundingBox(room.polygon);
  return {
    ...b,
    cx: (b.minX + b.maxX) / 2,
    cy: (b.minY + b.maxY) / 2,
  };
}
