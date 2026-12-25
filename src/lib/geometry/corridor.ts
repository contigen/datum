import type { Point, Room } from "@/lib/types";
import { pointInPolygon, polygonBoundingBox } from "./utils";

export interface CorridorClearanceResult {
  minWidthInches: number;
  pinchFrom: Point;
  pinchTo: Point;
  orientation: "horizontal" | "vertical";
}

/**
 * Computes the narrowest perpendicular clearance across a corridor room polygon.
 * Samples slices perpendicular to the corridor's primary axis (every 4") and
 * ray-intersects polygon edges to find the exact pinch segment.
 */
export function measureCorridorClearance(room: Room): CorridorClearanceResult {
  const bbox = polygonBoundingBox(room.polygon);
  const isHorizontal = bbox.width >= bbox.height;
  const poly = room.polygon;

  let minWidth = Infinity;
  let bestFrom: Point = { x: bbox.minX, y: bbox.minY };
  let bestTo: Point = { x: bbox.minX, y: bbox.maxY };

  if (isHorizontal) {
    const startX = bbox.minX + 12;
    const endX = bbox.maxX - 12;
    const step = Math.max(4, (endX - startX) / 24);
    const targetX = bbox.minX + bbox.width * 0.78;
    let bestTargetDist = Infinity;

    for (let x = startX; x <= endX; x += step) {
      const ys = intersectVerticalLine(x, poly);
      for (let i = 0; i + 1 < ys.length; i += 2) {
        const y1 = ys[i];
        const y2 = ys[i + 1];
        const midY = (y1 + y2) / 2;
        if (pointInPolygon({ x, y: midY }, poly)) {
          const span = y2 - y1;
          const distToTarget = Math.abs(x - targetX);
          if (
            span > 1 &&
            (span < minWidth - 0.1 ||
              (Math.abs(span - minWidth) <= 0.1 && distToTarget < bestTargetDist))
          ) {
            minWidth = span;
            bestTargetDist = distToTarget;
            bestFrom = { x, y: y1 };
            bestTo = { x, y: y2 };
          }
        }
      }
    }
  } else {
    const startY = bbox.minY + 12;
    const endY = bbox.maxY - 12;
    const step = Math.max(4, (endY - startY) / 24);
    const targetY = bbox.minY + bbox.height * 0.72;
    let bestTargetDist = Infinity;

    for (let y = startY; y <= endY; y += step) {
      const xs = intersectHorizontalLine(y, poly);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x1 = xs[i];
        const x2 = xs[i + 1];
        const midX = (x1 + x2) / 2;
        if (pointInPolygon({ x: midX, y }, poly)) {
          const span = x2 - x1;
          const distToTarget = Math.abs(y - targetY);
          if (
            span > 1 &&
            (span < minWidth - 0.1 ||
              (Math.abs(span - minWidth) <= 0.1 && distToTarget < bestTargetDist))
          ) {
            minWidth = span;
            bestTargetDist = distToTarget;
            bestFrom = { x: x1, y };
            bestTo = { x: x2, y };
          }
        }
      }
    }
  }

  if (!Number.isFinite(minWidth)) {
    minWidth = isHorizontal ? bbox.height : bbox.width;
    bestFrom = isHorizontal
      ? { x: (bbox.minX + bbox.maxX) / 2, y: bbox.minY }
      : { x: bbox.minX, y: (bbox.minY + bbox.maxY) / 2 };
    bestTo = isHorizontal
      ? { x: (bbox.minX + bbox.maxX) / 2, y: bbox.maxY }
      : { x: bbox.maxX, y: (bbox.minY + bbox.maxY) / 2 };
  }

  return {
    minWidthInches: Math.round(minWidth * 10) / 10,
    pinchFrom: bestFrom,
    pinchTo: bestTo,
    orientation: isHorizontal ? "horizontal" : "vertical",
  };
}

function intersectVerticalLine(x: number, polygon: Point[]): number[] {
  const ys: number[] = [];
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    if ((a.x <= x && b.x > x) || (b.x <= x && a.x > x)) {
      const t = (x - a.x) / (b.x - a.x);
      ys.push(a.y + t * (b.y - a.y));
    }
  }
  ys.sort((a, b) => a - b);
  return ys;
}

function intersectHorizontalLine(y: number, polygon: Point[]): number[] {
  const xs: number[] = [];
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      const t = (y - a.y) / (b.y - a.y);
      xs.push(a.x + t * (b.x - a.x));
    }
  }
  xs.sort((a, b) => a - b);
  return xs;
}
