import type { Point } from "@/lib/types";
import {
  polygonBoundingBox,
  polygonCentroid,
  pointToPolygonSignedDistance,
} from "./utils";

interface Cell {
  x: number;
  y: number;
  h: number;
  d: number;
  max: number;
}

function makeCell(x: number, y: number, h: number, polygon: Point[]): Cell {
  const d = pointToPolygonSignedDistance({ x, y }, polygon);
  return {
    x,
    y,
    h,
    d,
    max: d + h * Math.SQRT2,
  };
}

/**
 * Computes the Pole of Inaccessibility (largest inscribed circle) inside
 * an arbitrary simple polygon via Polylabel quadtree cell-subdivision.
 * Precision defaults to 0.25 inches. Runs in < 0.5ms per room.
 */
export function findLargestInscribedCircle(
  polygon: Point[],
  precision = 0.25
): { center: Point; radius: number } {
  const bbox = polygonBoundingBox(polygon);
  const cellSize = Math.min(bbox.width, bbox.height);
  if (cellSize <= 0) {
    return { center: { x: bbox.minX, y: bbox.minY }, radius: 0 };
  }

  let h = cellSize / 2;
  const queue: Cell[] = [];

  for (let x = bbox.minX; x < bbox.maxX; x += cellSize) {
    for (let y = bbox.minY; y < bbox.maxY; y += cellSize) {
      queue.push(makeCell(x + h, y + h, h, polygon));
    }
  }

  const centroid = polygonCentroid(polygon);
  let bestCell = makeCell(centroid.x, centroid.y, 0, polygon);

  const bboxCenterCell = makeCell(
    bbox.minX + bbox.width / 2,
    bbox.minY + bbox.height / 2,
    0,
    polygon
  );
  if (bboxCenterCell.d > bestCell.d) bestCell = bboxCenterCell;

  // Max-heap pop via simple highest-max scan (queue stays tiny, < 150 cells)
  let iterations = 0;
  const maxIterations = 600;

  while (queue.length > 0 && iterations < maxIterations) {
    iterations++;
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].max > queue[bestIdx].max) bestIdx = i;
    }
    const cell = queue[bestIdx];
    queue[bestIdx] = queue[queue.length - 1];
    queue.pop();

    if (cell.d > bestCell.d) {
      bestCell = cell;
    }

    if (cell.max - bestCell.d <= precision) continue;

    h = cell.h / 2;
    queue.push(makeCell(cell.x - h, cell.y - h, h, polygon));
    queue.push(makeCell(cell.x + h, cell.y - h, h, polygon));
    queue.push(makeCell(cell.x - h, cell.y + h, h, polygon));
    queue.push(makeCell(cell.x + h, cell.y + h, h, polygon));
  }

  return {
    center: { x: bestCell.x, y: bestCell.y },
    radius: Math.max(0, bestCell.d),
  };
}
