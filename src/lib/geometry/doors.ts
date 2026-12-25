import type { Door, DoorGeometryInfo, Point, Wall } from "@/lib/types";
import { dist, pointToSegmentDistance, segmentIntersection } from "./utils";

/**
 * Computes deterministic door geometry: jamb endpoints, clear opening width,
 * 9-point 90-degree swing arc, and collision detection against non-parent walls.
 */
export function evaluateDoorGeometry(
  door: Door,
  wall: Wall,
  allWalls: Wall[]
): DoorGeometryInfo {
  const wallLen = dist(wall.start, wall.end);
  const ux = wallLen > 0 ? (wall.end.x - wall.start.x) / wallLen : 1;
  const uy = wallLen > 0 ? (wall.end.y - wall.start.y) / wallLen : 0;

  // Normal perpendicular to wall
  const nx = -uy * door.swingSide;
  const ny = ux * door.swingSide;

  const clampedOffset = Math.max(0, Math.min(door.offset, Math.max(0, wallLen - door.width)));
  const jambStart: Point = {
    x: wall.start.x + ux * clampedOffset,
    y: wall.start.y + uy * clampedOffset,
  };
  const jambEnd: Point = {
    x: jambStart.x + ux * door.width,
    y: jambStart.y + uy * door.width,
  };

  // Clear opening width per ADA §404.2.3
  const clearDeduction =
    door.type === "hinged" ? 2 : door.type === "double" ? 4 : 1;
  const clearWidthInches = Math.max(0, door.width - clearDeduction);

  const hingePoint = jambStart;
  const leafLength = door.type === "double" ? door.width / 2 : door.width;
  const leafEndOpen: Point = {
    x: hingePoint.x + nx * leafLength,
    y: hingePoint.y + ny * leafLength,
  };

  const swingArcPoints: Point[] = [];
  let hasSwingCollision = false;
  let collisionPoint: Point | undefined;

  if (door.type === "hinged") {
    const samples = 9;
    const baseAngle = Math.atan2(uy, ux);
    const openAngle = Math.atan2(ny, nx);

    // Compute shortest 90-degree angular sweep from closed (along wall) to open (normal)
    let deltaAngle = openAngle - baseAngle;
    while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;

    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      const angle = baseAngle + deltaAngle * frac;
      swingArcPoints.push({
        x: hingePoint.x + Math.cos(angle) * leafLength,
        y: hingePoint.y + Math.sin(angle) * leafLength,
      });
    }

    // Check every sampled arc chord + swept leaf ray against all non-parent walls
    const otherWalls = allWalls.filter((w) => w.id !== wall.id);

    for (const other of otherWalls) {
      // Skip walls whose endpoint meets the hinge itself at distance < 2"
      for (let i = 1; i < swingArcPoints.length; i++) {
        const pPrev = swingArcPoints[i - 1];
        const pCurr = swingArcPoints[i];

        // 1. Arc chord intersects other wall
        const hitChord = segmentIntersection(pPrev, pCurr, other.start, other.end, 0.02);
        if (hitChord) {
          hasSwingCollision = true;
          collisionPoint = hitChord;
          break;
        }

        // 2. Door leaf ray at sample angle intersects other wall (skip i=0 which lies on parent wall)
        if (i >= 2) {
          const hitLeaf = segmentIntersection(
            hingePoint,
            pCurr,
            other.start,
            other.end,
            0.03
          );
          if (hitLeaf) {
            hasSwingCollision = true;
            collisionPoint = hitLeaf;
            break;
          }

          // Also catch walls passing within half wall thickness of the leaf tip
          const tipDist = pointToSegmentDistance(pCurr, other.start, other.end);
          if (tipDist < other.thickness * 0.45 && i >= 2) {
            hasSwingCollision = true;
            collisionPoint = pCurr;
            break;
          }
        }
      }
      if (hasSwingCollision) break;
    }
  }

  return {
    doorId: door.id,
    wallId: wall.id,
    jambStart,
    jambEnd,
    hingePoint,
    leafEndOpen,
    clearWidthInches,
    swingArcPoints,
    hasSwingCollision,
    collisionPoint,
  };
}
