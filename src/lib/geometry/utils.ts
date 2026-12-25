import type { Point } from "@/lib/types";

export function dist(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

export function pointToSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > p.y !== yj > p.y &&
      p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Signed distance from a point to a polygon outline.
 * Positive if inside, negative if outside.
 */
export function pointToPolygonSignedDistance(p: Point, polygon: Point[]): number {
  let minDist = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const d = pointToSegmentDistance(p, polygon[j], polygon[i]);
    if (d < minDist) minDist = d;
  }
  return pointInPolygon(p, polygon) ? minDist : -minDist;
}

export function polygonBoundingBox(polygon: Point[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** Area of polygon in square inches (Shoelace formula) */
export function polygonAreaSqInches(polygon: Point[]): number {
  let sum = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    sum += (polygon[j].x + polygon[i].x) * (polygon[j].y - polygon[i].y);
  }
  return Math.abs(sum) / 2;
}

export function polygonAreaSqFeet(polygon: Point[]): number {
  return polygonAreaSqInches(polygon) / 144;
}

export function polygonCentroid(polygon: Point[]): Point {
  let cx = 0;
  let cy = 0;
  let area2 = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const cross = polygon[j].x * polygon[i].y - polygon[i].x * polygon[j].y;
    area2 += cross;
    cx += (polygon[j].x + polygon[i].x) * cross;
    cy += (polygon[j].y + polygon[i].y) * cross;
  }
  if (Math.abs(area2) < 1e-6) {
    const bbox = polygonBoundingBox(polygon);
    return { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 };
  }
  return {
    x: cx / (3 * area2),
    y: cy / (3 * area2),
  };
}

/**
 * Segment-segment intersection. Returns intersection point or null.
 * Uses a small endpoint epsilon so touching joints don't false-positive.
 */
export function segmentIntersection(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point,
  eps = 0.01
): Point | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;

  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-9) return null;

  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;

  if (t > eps && t < 1 - eps && u > eps && u < 1 - eps) {
    return {
      x: a1.x + t * dax,
      y: a1.y + t * day,
    };
  }
  return null;
}

export function formatInchesToFeetInches(inches: number): string {
  const rounded = Math.round(inches * 10) / 10;
  const feet = Math.floor(rounded / 12);
  const rem = Math.round((rounded - feet * 12) * 10) / 10;
  if (feet <= 0) return `${rem}"`;
  if (rem === 0) return `${feet}' 0"`;
  return `${feet}' ${rem}"`;
}
