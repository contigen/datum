import type { EgressPathResult, FloorPlan, Point, Room } from "@/lib/types";
import { dist, pointInPolygon, pointToSegmentDistance, polygonCentroid } from "./utils";

const CELL_SIZE = 6; // 6-inch occupancy grid

interface Grid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

function buildOccupancyGrid(plan: FloorPlan): Grid {
  const cols = Math.max(4, Math.ceil(plan.widthInches / CELL_SIZE));
  const rows = Math.max(4, Math.ceil(plan.heightInches / CELL_SIZE));
  const blocked = new Uint8Array(cols * rows);

  // Rasterize walls
  for (const wall of plan.walls) {
    const pad = Math.max(3, wall.thickness / 2);
    const minC = Math.max(
      0,
      Math.floor((Math.min(wall.start.x, wall.end.x) - pad) / CELL_SIZE)
    );
    const maxC = Math.min(
      cols - 1,
      Math.ceil((Math.max(wall.start.x, wall.end.x) + pad) / CELL_SIZE)
    );
    const minR = Math.max(
      0,
      Math.floor((Math.min(wall.start.y, wall.end.y) - pad) / CELL_SIZE)
    );
    const maxR = Math.min(
      rows - 1,
      Math.ceil((Math.max(wall.start.y, wall.end.y) + pad) / CELL_SIZE)
    );

    for (let r = minR; r <= maxR; r++) {
      const py = (r + 0.5) * CELL_SIZE;
      for (let c = minC; c <= maxC; c++) {
        const px = (c + 0.5) * CELL_SIZE;
        if (pointToSegmentDistance({ x: px, y: py }, wall.start, wall.end) <= pad) {
          blocked[r * cols + c] = 1;
        }
      }
    }
  }

  // Carve out doors so A* passes cleanly through openings
  const wallMap = new Map(plan.walls.map((w) => [w.id, w]));
  for (const door of plan.doors) {
    const wall = wallMap.get(door.wallId);
    if (!wall) continue;
    const wallLen = dist(wall.start, wall.end);
    if (wallLen < 1) continue;
    const ux = (wall.end.x - wall.start.x) / wallLen;
    const uy = (wall.end.y - wall.start.y) / wallLen;

    const a: Point = {
      x: wall.start.x + ux * door.offset,
      y: wall.start.y + uy * door.offset,
    };
    const b: Point = {
      x: a.x + ux * door.width,
      y: a.y + uy * door.width,
    };

    const carvePad = Math.max(6, wall.thickness + 3);
    const minC = Math.max(
      0,
      Math.floor((Math.min(a.x, b.x) - carvePad) / CELL_SIZE)
    );
    const maxC = Math.min(
      cols - 1,
      Math.ceil((Math.max(a.x, b.x) + carvePad) / CELL_SIZE)
    );
    const minR = Math.max(
      0,
      Math.floor((Math.min(a.y, b.y) - carvePad) / CELL_SIZE)
    );
    const maxR = Math.min(
      rows - 1,
      Math.ceil((Math.max(a.y, b.y) + carvePad) / CELL_SIZE)
    );

    for (let r = minR; r <= maxR; r++) {
      const py = (r + 0.5) * CELL_SIZE;
      for (let c = minC; c <= maxC; c++) {
        const px = (c + 0.5) * CELL_SIZE;
        if (pointToSegmentDistance({ x: px, y: py }, a, b) <= carvePad) {
          blocked[r * cols + c] = 0;
        }
      }
    }
  }

  return { cols, rows, blocked };
}

function toCell(p: Point, grid: Grid): { c: number; r: number } {
  const c = Math.max(0, Math.min(grid.cols - 1, Math.floor(p.x / CELL_SIZE)));
  const r = Math.max(0, Math.min(grid.rows - 1, Math.floor(p.y / CELL_SIZE)));
  return { c, r };
}

function findNearestWalkable(
  startC: number,
  startR: number,
  grid: Grid
): { c: number; r: number } | null {
  if (!grid.blocked[startR * grid.cols + startC]) {
    return { c: startC, r: startR };
  }
  for (let rad = 1; rad <= 5; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const nr = startR + dr;
        const nc = startC + dc;
        if (
          nr >= 0 &&
          nr < grid.rows &&
          nc >= 0 &&
          nc < grid.cols &&
          !grid.blocked[nr * grid.cols + nc]
        ) {
          return { c: nc, r: nr };
        }
      }
    }
  }
  return null;
}

const DIRS = [
  { dc: 1, dr: 0, cost: 1 },
  { dc: -1, dr: 0, cost: 1 },
  { dc: 0, dr: 1, cost: 1 },
  { dc: 0, dr: -1, cost: 1 },
  { dc: 1, dr: 1, cost: Math.SQRT2 },
  { dc: -1, dr: 1, cost: Math.SQRT2 },
  { dc: 1, dr: -1, cost: Math.SQRT2 },
  { dc: -1, dr: -1, cost: Math.SQRT2 },
];

function runAStar(
  start: Point,
  goal: Point,
  grid: Grid
): Point[] | null {
  const sRaw = toCell(start, grid);
  const gRaw = toCell(goal, grid);
  const s = findNearestWalkable(sRaw.c, sRaw.r, grid);
  const g = findNearestWalkable(gRaw.c, gRaw.r, grid);
  if (!s || !g) return null;

  const total = grid.cols * grid.rows;
  const startIdx = s.r * grid.cols + s.c;
  const goalIdx = g.r * grid.cols + g.c;

  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  gScore[startIdx] = 0;

  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);

  const closed = new Uint8Array(total);

  // Binary min-heap storing [fScore, nodeIdx]
  const heapF: number[] = [Math.hypot(g.c - s.c, g.r - s.r)];
  const heapN: number[] = [startIdx];

  const push = (f: number, n: number) => {
    heapF.push(f);
    heapN.push(n);
    let idx = heapF.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (heapF[parent] <= heapF[idx]) break;
      [heapF[parent], heapF[idx]] = [heapF[idx], heapF[parent]];
      [heapN[parent], heapN[idx]] = [heapN[idx], heapN[parent]];
      idx = parent;
    }
  };

  const pop = (): number => {
    const top = heapN[0];
    const lastF = heapF.pop()!;
    const lastN = heapN.pop()!;
    if (heapF.length > 0) {
      heapF[0] = lastF;
      heapN[0] = lastN;
      let idx = 0;
      const len = heapF.length;
      while (true) {
        let smallest = idx;
        const l = 2 * idx + 1;
        const r = 2 * idx + 2;
        if (l < len && heapF[l] < heapF[smallest]) smallest = l;
        if (r < len && heapF[r] < heapF[smallest]) smallest = r;
        if (smallest === idx) break;
        [heapF[smallest], heapF[idx]] = [heapF[idx], heapF[smallest]];
        [heapN[smallest], heapN[idx]] = [heapN[idx], heapN[smallest]];
        idx = smallest;
      }
    }
    return top;
  };

  while (heapN.length > 0) {
    const curr = pop();
    if (curr === goalIdx) {
      // Reconstruct path
      const rawPoints: Point[] = [];
      let cur = curr;
      while (cur !== -1) {
        const cr = Math.floor(cur / grid.cols);
        const cc = cur % grid.cols;
        rawPoints.push({
          x: (cc + 0.5) * CELL_SIZE,
          y: (cr + 0.5) * CELL_SIZE,
        });
        cur = cameFrom[cur];
      }
      rawPoints.reverse();
      return simplifyPath(rawPoints);
    }

    if (closed[curr]) continue;
    closed[curr] = 1;

    const cr = Math.floor(curr / grid.cols);
    const cc = curr % grid.cols;

    for (const d of DIRS) {
      const nc = cc + d.dc;
      const nr = cr + d.dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const nextIdx = nr * grid.cols + nc;
      if (closed[nextIdx] || grid.blocked[nextIdx]) continue;

      // Prevent diagonal corner cutting across walls
      if (d.dc !== 0 && d.dr !== 0) {
        if (
          grid.blocked[cr * grid.cols + nc] ||
          grid.blocked[nr * grid.cols + cc]
        ) {
          continue;
        }
      }

      const tentativeG = gScore[curr] + d.cost;
      if (tentativeG < gScore[nextIdx]) {
        cameFrom[nextIdx] = curr;
        gScore[nextIdx] = tentativeG;
        const h = Math.hypot(g.c - nc, g.r - nr);
        push(tentativeG + h, nextIdx);
      }
    }
  }

  return null;
}

function simplifyPath(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = out[out.length - 1];
    const curr = points[i];
    const next = points[i + 1];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    if (cross > 1e-2) {
      out.push(curr);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i - 1], points[i]);
  }
  return Math.round(len * 10) / 10;
}

function getFarthestInteriorPoint(room: Room, exits: Point[]): Point {
  const centroid = polygonCentroid(room.polygon);
  const candidates: Point[] = [centroid];

  for (const v of room.polygon) {
    const d = dist(v, centroid);
    if (d > 1) {
      const inset = Math.min(14, d * 0.45);
      const p: Point = {
        x: v.x + ((centroid.x - v.x) / d) * inset,
        y: v.y + ((centroid.y - v.y) / d) * inset,
      };
      if (pointInPolygon(p, room.polygon)) {
        candidates.push(p);
      }
    }
  }

  let best = centroid;
  let bestMinExitDist = -1;

  for (const c of candidates) {
    let minD = Infinity;
    for (const ex of exits) {
      const d = dist(c, ex);
      if (d < minD) minD = d;
    }
    if (minD > bestMinExitDist) {
      bestMinExitDist = minD;
      best = c;
    }
  }

  return best;
}

export function computeEgressPaths(
  plan: FloorPlan,
  maxTravelInches: number
): EgressPathResult[] {
  const wallMap = new Map(plan.walls.map((w) => [w.id, w]));
  const exitDoors = plan.doors.filter((d) => d.isExit);
  if (exitDoors.length === 0) return [];

  const exitPoints: Point[] = [];
  for (const door of exitDoors) {
    const wall = wallMap.get(door.wallId);
    if (!wall) continue;
    const len = dist(wall.start, wall.end);
    if (len < 1) continue;
    const ux = (wall.end.x - wall.start.x) / len;
    const uy = (wall.end.y - wall.start.y) / len;
    const mid: Point = {
      x: wall.start.x + ux * (door.offset + door.width / 2),
      y: wall.start.y + uy * (door.offset + door.width / 2),
    };
    // Nudge slightly inside plan bounds
    const clamped: Point = {
      x: Math.max(8, Math.min(plan.widthInches - 8, mid.x)),
      y: Math.max(8, Math.min(plan.heightInches - 8, mid.y)),
    };
    exitPoints.push(clamped);
  }

  if (exitPoints.length === 0) return [];

  const grid = buildOccupancyGrid(plan);
  const habitableTypes = new Set(["bedroom", "office", "living", "dining", "kitchen"]);
  const results: EgressPathResult[] = [];

  for (const room of plan.rooms) {
    if (!habitableTypes.has(room.type)) continue;
    const origin = getFarthestInteriorPoint(room, exitPoints);

    let shortestPath: Point[] | null = null;
    let shortestLen = Infinity;

    for (const ex of exitPoints) {
      const p = runAStar(origin, ex, grid);
      if (p) {
        const l = pathLength(p);
        if (l < shortestLen) {
          shortestLen = l;
          shortestPath = p;
        }
      }
    }

    if (shortestPath) {
      results.push({
        roomId: room.id,
        roomName: room.name,
        points: shortestPath,
        lengthInches: shortestLen,
        maxInches: maxTravelInches,
        compliant: shortestLen <= maxTravelInches,
      });
    }
  }

  return results;
}
