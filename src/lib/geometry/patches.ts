import type { FloorPlan, PlanPatch, Point, Wall } from "@/lib/types";
import { dist, pointToSegmentDistance } from "./utils";

const JOINT_EPS = 2.0;

function isVerticalWall(w: Wall): boolean {
  return Math.abs(w.end.x - w.start.x) <= Math.abs(w.end.y - w.start.y);
}

function pointNearPoint(a: Point, b: Point, eps = JOINT_EPS): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

/**
 * Deterministically applies a PlanPatch to a FloorPlan and returns a new FloorPlan.
 * Used identically by wall dragging, inspector controls, AI remediation, and Copilot.
 */
export function applyPlanPatch(plan: FloorPlan, patch: PlanPatch): FloorPlan {
  if (patch.type === "move_wall") {
    const targetWall = plan.walls.find((w) => w.id === patch.wallId);
    if (!targetWall || targetWall.locked || targetWall.isExterior) {
      return plan;
    }

    const vertical = isVerticalWall(targetWall);
    // Lock motion perpendicular to the wall orientation for crisp CAD orthogonal drags
    const rawDx = vertical ? Math.round(patch.dx) : 0;
    const rawDy = vertical ? 0 : Math.round(patch.dy);
    if (rawDx === 0 && rawDy === 0) return plan;

    // Clamp inside exterior envelope with 18" margin
    const margin = 18;
    const minNewX = Math.min(targetWall.start.x, targetWall.end.x) + rawDx;
    const maxNewX = Math.max(targetWall.start.x, targetWall.end.x) + rawDx;
    const minNewY = Math.min(targetWall.start.y, targetWall.end.y) + rawDy;
    const maxNewY = Math.max(targetWall.start.y, targetWall.end.y) + rawDy;

    let dx = rawDx;
    let dy = rawDy;
    if (vertical) {
      if (minNewX < margin) dx = Math.round(margin - Math.min(targetWall.start.x, targetWall.end.x));
      if (maxNewX > plan.widthInches - margin) {
        dx = Math.round(plan.widthInches - margin - Math.max(targetWall.start.x, targetWall.end.x));
      }
    } else {
      if (minNewY < margin) dy = Math.round(margin - Math.min(targetWall.start.y, targetWall.end.y));
      if (maxNewY > plan.heightInches - margin) {
        dy = Math.round(plan.heightInches - margin - Math.max(targetWall.start.y, targetWall.end.y));
      }
    }

    if (dx === 0 && dy === 0) return plan;

    const origStart = targetWall.start;
    const origEnd = targetWall.end;

    // 1. Update target wall and keep attached perpendicular interior walls joined
    const newWalls = plan.walls.map((w) => {
      if (w.id === targetWall.id) {
        return {
          ...w,
          start: { x: w.start.x + dx, y: w.start.y + dy },
          end: { x: w.end.x + dx, y: w.end.y + dy },
        };
      }
      if (w.isExterior || w.locked) return w;

      const startOnWall =
        pointToSegmentDistance(w.start, origStart, origEnd) <= JOINT_EPS;
      const endOnWall =
        pointToSegmentDistance(w.end, origStart, origEnd) <= JOINT_EPS;

      if (!startOnWall && !endOnWall) return w;

      // Only stretch/shrink perpendicular walls touching the moved wall
      const otherVertical = isVerticalWall(w);
      if (otherVertical === vertical) return w;

      return {
        ...w,
        start: startOnWall ? { x: w.start.x + dx, y: w.start.y + dy } : w.start,
        end: endOnWall ? { x: w.end.x + dx, y: w.end.y + dy } : w.end,
      };
    });

    // 2. Clamp any doors on resized walls so they stay within wall length
    const wallMap = new Map(newWalls.map((w) => [w.id, w]));
    const newDoors = plan.doors.map((door) => {
      const w = wallMap.get(door.wallId);
      if (!w) return door;
      const len = dist(w.start, w.end);
      const maxOffset = Math.max(2, len - door.width - 2);
      if (door.offset > maxOffset) {
        return { ...door, offset: Math.max(2, Math.floor(maxOffset)) };
      }
      return door;
    });

    // 3. Update connected room polygon vertices that sit on the moved wall segment
    const newRooms = plan.rooms.map((room) => {
      let changed = false;
      const updatedPoly = room.polygon.map((pt) => {
        const onSegment =
          pointToSegmentDistance(pt, origStart, origEnd) <= JOINT_EPS ||
          pointNearPoint(pt, origStart) ||
          pointNearPoint(pt, origEnd);
        if (!onSegment) return pt;
        changed = true;
        return {
          x: pt.x + dx,
          y: pt.y + dy,
        };
      });
      return changed ? { ...room, polygon: updatedPoly } : room;
    });

    return {
      ...plan,
      walls: newWalls,
      doors: newDoors,
      rooms: newRooms,
    };
  }

  if (patch.type === "update_door") {
    const wallMap = new Map(plan.walls.map((w) => [w.id, w]));
    const newDoors = plan.doors.map((door) => {
      if (door.id !== patch.doorId) return door;
      const next = {
        ...door,
        ...patch.patch,
      };
      const w = wallMap.get(door.wallId);
      if (w) {
        const len = dist(w.start, w.end);
        const clampedWidth = Math.min(next.width, Math.max(20, len - 4));
        const maxOffset = Math.max(2, len - clampedWidth - 2);
        next.width = clampedWidth;
        next.offset = Math.min(next.offset, maxOffset);
      }
      return next;
    });
    return { ...plan, doors: newDoors };
  }

  if (patch.type === "toggle_egress_window") {
    const newRooms = plan.rooms.map((room) =>
      room.id === patch.roomId
        ? { ...room, hasEgressWindow: patch.hasEgressWindow }
        : room
    );
    return { ...plan, rooms: newRooms };
  }

  return plan;
}

export function applyPlanPatches(plan: FloorPlan, patches: PlanPatch[]): FloorPlan {
  return patches.reduce((acc, patch) => applyPlanPatch(acc, patch), plan);
}
