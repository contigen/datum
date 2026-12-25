import type {
  AdaCircleResult,
  AuditReport,
  CodeRule,
  DoorGeometryInfo,
  FloorPlan,
  PlanPatch,
  Violation,
} from "@/lib/types";
import { findLargestInscribedCircle } from "./adaCircle";
import { measureCorridorClearance } from "./corridor";
import { evaluateDoorGeometry } from "./doors";
import { computeEgressPaths } from "./egress";
import {
  pointToSegmentDistance,
  polygonAreaSqFeet,
  polygonBoundingBox,
  polygonCentroid,
} from "./utils";

function ruleAppliesToOccupancy(rule: CodeRule, occupancy: FloorPlan["occupancy"]): boolean {
  const hasRes = rule.appliesTo.includes("residential");
  const hasComm = rule.appliesTo.includes("commercial");
  if (hasRes && !hasComm) return occupancy === "residential";
  if (hasComm && !hasRes) return occupancy === "commercial";
  return true;
}

function findAdjustablePartitionWallForRoom(
  plan: FloorPlan,
  roomId: string,
  preferAxis: "vertical" | "horizontal"
): { wallId: string; dx: number; dy: number } | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const bbox = polygonBoundingBox(room.polygon);
  const center = polygonCentroid(room.polygon);

  const candidates: Array<{
    wallId: string;
    dx: number;
    dy: number;
    length: number;
    touchesBothEnds: boolean;
  }> = [];

  for (const wall of plan.walls) {
    if (wall.isExterior || wall.locked) continue;
    const isVert =
      Math.abs(wall.end.x - wall.start.x) < Math.abs(wall.end.y - wall.start.y);
    if (preferAxis === "vertical" && !isVert) continue;
    if (preferAxis === "horizontal" && isVert) continue;

    // Check if wall lies on room polygon boundary
    const mid = {
      x: (wall.start.x + wall.end.x) / 2,
      y: (wall.start.y + wall.end.y) / 2,
    };
    let touches = false;
    for (
      let i = 0, j = room.polygon.length - 1;
      i < room.polygon.length;
      j = i++
    ) {
      if (pointToSegmentDistance(mid, room.polygon[j], room.polygon[i]) <= 2.5) {
        touches = true;
        break;
      }
    }
    if (!touches) continue;

    // Check how well this wall spans the room edge (prefer full-span walls)
    const wallLen = Math.hypot(
      wall.end.x - wall.start.x,
      wall.end.y - wall.start.y
    );
    const roomSpan = isVert ? bbox.height : bbox.width;
    const touchesBothEnds = wallLen >= roomSpan - 2;

    if (isVert) {
      const sign = mid.x >= center.x ? 1 : -1;
      const needed = Math.max(4, Math.ceil(62 - bbox.width));
      candidates.push({
        wallId: wall.id,
        dx: sign * needed,
        dy: 0,
        length: wallLen,
        touchesBothEnds,
      });
    } else {
      const sign = mid.y >= center.y ? 1 : -1;
      candidates.push({
        wallId: wall.id,
        dx: 0,
        dy: sign * 6,
        length: wallLen,
        touchesBothEnds,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (a.touchesBothEnds !== b.touchesBothEnds) {
      return a.touchesBothEnds ? -1 : 1;
    }
    if (Math.abs(a.length - b.length) > 1) {
      return b.length - a.length;
    }
    // Prefer expanding east (+dx) or south (+dy) over west/north
    const aPos = a.dx > 0 || a.dy > 0 ? 1 : 0;
    const bPos = b.dx > 0 || b.dy > 0 ? 1 : 0;
    return bPos - aPos;
  });

  const best = candidates[0];
  return { wallId: best.wallId, dx: best.dx, dy: best.dy };
}

/**
 * Master deterministic building-code audit runner.
 * Executes synchronously in < 10ms for 60fps CAD interactions.
 */
export function runDeterministicAudit(
  plan: FloorPlan,
  rules: CodeRule[]
): AuditReport {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const activeRules = rules.filter(
    (r) => (r.enabled ?? true) && ruleAppliesToOccupancy(r, plan.occupancy)
  );

  const violations: Violation[] = [];
  const adaCircles: AdaCircleResult[] = [];
  const doorGeometries: DoorGeometryInfo[] = [];

  let totalChecks = 0;
  let passedChecks = 0;

  const wallMap = new Map(plan.walls.map((w) => [w.id, w]));

  // 1. ADA Turning Circles (Pole of Inaccessibility)
  const adaRules = activeRules.filter((r) => r.category === "ada");
  for (const room of plan.rooms) {
    const matchingRules = adaRules.filter(
      (r) =>
        r.appliesTo.includes(room.type) ||
        r.appliesTo.includes("all_rooms") ||
        (room.type === "bathroom" && r.appliesTo.length === 0)
    );
    if (matchingRules.length === 0) continue;

    const { center, radius } = findLargestInscribedCircle(room.polygon, 0.25);
    const diameter = Math.round(radius * 2 * 10) / 10;

    // Pick strictest threshold for overlay
    const maxRequired = Math.max(...matchingRules.map((r) => r.thresholdInches));
    adaCircles.push({
      roomId: room.id,
      roomName: room.name,
      center,
      actualRadius: radius,
      requiredRadius: maxRequired / 2,
      compliant: diameter >= maxRequired - 0.1,
    });

    for (const rule of matchingRules) {
      totalChecks++;
      if (diameter >= rule.thresholdInches - 0.1) {
        passedChecks++;
      } else {
        const deficit = Math.ceil(rule.thresholdInches - diameter);
        const wallHint = findAdjustablePartitionWallForRoom(plan, room.id, "vertical") ??
          findAdjustablePartitionWallForRoom(plan, room.id, "horizontal");

        let suggestedPatch: PlanPatch | undefined;
        if (wallHint) {
          suggestedPatch = {
            type: "move_wall",
            wallId: wallHint.wallId,
            dx: wallHint.dx !== 0 ? Math.sign(wallHint.dx) * (deficit + 2) : 0,
            dy: wallHint.dy !== 0 ? Math.sign(wallHint.dy) * (deficit + 2) : 0,
          };
        }

        violations.push({
          id: `v-${rule.id}-${room.id}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${room.name}: ${rule.title}`,
          category: "ada",
          severity: rule.severity,
          entityId: room.id,
          entityName: room.name,
          measuredValue: diameter,
          requiredValue: rule.thresholdInches,
          unit: "in",
          message: `Max inscribed turning circle is ${diameter.toFixed(1)}" Ø — ${deficit}" short of the ${rule.thresholdInches}" Ø minimum.`,
          focusPoint: center,
          geometry: {
            type: "circle",
            center,
            actualRadius: radius,
            requiredRadius: rule.thresholdInches / 2,
          },
          suggestedPatch,
        });
      }
    }
  }

  // 2. Door Clear Opening Width & 90° Swing-Arc Collision
  const doorWidthRules = activeRules.filter(
    (r) => r.category === "door" && r.thresholdInches > 0
  );
  const doorSwingRules = activeRules.filter(
    (r) => r.category === "door" && r.thresholdInches === 0
  );

  for (const door of plan.doors) {
    const wall = wallMap.get(door.wallId);
    if (!wall) continue;
    const geom = evaluateDoorGeometry(door, wall, plan.walls);
    doorGeometries.push(geom);

    const doorMid = {
      x: (geom.jambStart.x + geom.jambEnd.x) / 2,
      y: (geom.jambStart.y + geom.jambEnd.y) / 2,
    };
    const doorLabel = door.label ?? `Door ${door.id}`;

    for (const rule of doorWidthRules) {
      const applies =
        rule.appliesTo.includes("all_doors") ||
        (door.isExit && rule.appliesTo.includes("exit_doors")) ||
        rule.appliesTo.length === 0;
      if (!applies) continue;

      totalChecks++;
      if (geom.clearWidthInches >= rule.thresholdInches - 0.05) {
        passedChecks++;
      } else {
        const neededNominal =
          rule.thresholdInches + (door.type === "hinged" ? 2 : 1);
        violations.push({
          id: `v-${rule.id}-${door.id}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${doorLabel}: ${rule.title}`,
          category: "door",
          severity: rule.severity,
          entityId: door.id,
          entityName: doorLabel,
          measuredValue: geom.clearWidthInches,
          requiredValue: rule.thresholdInches,
          unit: "in",
          message: `Clear opening is ${geom.clearWidthInches}" (${door.width}" ${door.type}) — requires at least ${rule.thresholdInches}" clear.`,
          focusPoint: doorMid,
          geometry: {
            type: "segment",
            from: geom.jambStart,
            to: geom.jambEnd,
            label: `${geom.clearWidthInches}" clr`,
          },
          suggestedPatch: {
            type: "update_door",
            doorId: door.id,
            patch: { width: neededNominal },
          },
        });
      }
    }

    if (door.type === "hinged" && doorSwingRules.length > 0) {
      for (const rule of doorSwingRules) {
        totalChecks++;
        if (!geom.hasSwingCollision) {
          passedChecks++;
        } else {
          const arcStart = geom.swingArcPoints[0] ?? geom.jambEnd;
          const arcEnd =
            geom.swingArcPoints[geom.swingArcPoints.length - 1] ??
            geom.leafEndOpen;
          violations.push({
            id: `v-${rule.id}-${door.id}`,
            ruleId: rule.id,
            code: rule.code,
            title: `${doorLabel}: Swing-Arc Obstruction`,
            category: "door",
            severity: rule.severity,
            entityId: door.id,
            entityName: doorLabel,
            measuredValue: 0,
            requiredValue: 90,
            unit: "in",
            message: `90° hinged swing arc intersects an adjacent partition wall. Convert to a pocket door or reverse swing direction.`,
            focusPoint: geom.collisionPoint ?? doorMid,
            geometry: {
              type: "arc",
              center: geom.hingePoint,
              radius: door.width,
              startAngle: Math.atan2(
                arcStart.y - geom.hingePoint.y,
                arcStart.x - geom.hingePoint.x
              ),
              endAngle: Math.atan2(
                arcEnd.y - geom.hingePoint.y,
                arcEnd.x - geom.hingePoint.x
              ),
              collisionPoint: geom.collisionPoint,
            },
            suggestedPatch: {
              type: "update_door",
              doorId: door.id,
              patch: { type: "pocket" },
            },
          });
        }
      }
    }
  }

  // 3. Corridor Width Checks
  const corridorRules = activeRules.filter((r) => r.category === "corridor");
  for (const room of plan.rooms) {
    if (room.type !== "corridor") continue;
    const result = measureCorridorClearance(room);

    for (const rule of corridorRules) {
      totalChecks++;
      if (result.minWidthInches >= rule.thresholdInches - 0.1) {
        passedChecks++;
      } else {
        const deficit = Math.ceil(rule.thresholdInches - result.minWidthInches);
        const preferAxis =
          result.orientation === "horizontal" ? "horizontal" : "vertical";
        const wallHint = findAdjustablePartitionWallForRoom(
          plan,
          room.id,
          preferAxis
        );
        let suggestedPatch: PlanPatch | undefined;
        if (wallHint) {
          suggestedPatch = {
            type: "move_wall",
            wallId: wallHint.wallId,
            dx: wallHint.dx !== 0 ? Math.sign(wallHint.dx) * (deficit + 2) : 0,
            dy: wallHint.dy !== 0 ? Math.sign(wallHint.dy) * (deficit + 2) : 0,
          };
        }

        violations.push({
          id: `v-${rule.id}-${room.id}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${room.name}: ${rule.title}`,
          category: "corridor",
          severity: rule.severity,
          entityId: room.id,
          entityName: room.name,
          measuredValue: result.minWidthInches,
          requiredValue: rule.thresholdInches,
          unit: "in",
          message: `Narrowest corridor pinch point measures ${result.minWidthInches.toFixed(1)}" — ${deficit}" below the ${rule.thresholdInches}" minimum.`,
          focusPoint: {
            x: (result.pinchFrom.x + result.pinchTo.x) / 2,
            y: (result.pinchFrom.y + result.pinchTo.y) / 2,
          },
          geometry: {
            type: "segment",
            from: result.pinchFrom,
            to: result.pinchTo,
            label: `${result.minWidthInches.toFixed(0)}"`,
          },
          suggestedPatch,
        });
      }
    }
  }

  // 4. Bedroom Emergency Escape Opening (Egress Window) & A* Egress Travel Distance
  const egressWindowRules = activeRules.filter(
    (r) => r.category === "egress" && r.appliesTo.includes("bedroom")
  );
  for (const room of plan.rooms) {
    if (room.type !== "bedroom") continue;
    for (const rule of egressWindowRules) {
      totalChecks++;
      if (room.hasEgressWindow) {
        passedChecks++;
      } else {
        const centroid = polygonCentroid(room.polygon);
        const bbox = polygonBoundingBox(room.polygon);
        // Pin directly on the exterior south wall where the operable egress window belongs
        const winAnchor = { x: centroid.x, y: bbox.maxY };
        violations.push({
          id: `v-${rule.id}-${room.id}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${room.name}: Missing Egress Window`,
          category: "egress",
          severity: rule.severity,
          entityId: room.id,
          entityName: room.name,
          measuredValue: 0,
          requiredValue: 1,
          unit: "bool",
          message: `Sleeping room lacks a compliant operable emergency escape and rescue window opening.`,
          focusPoint: winAnchor,
          geometry: {
            type: "point",
            position: winAnchor,
          },
          suggestedPatch: {
            type: "toggle_egress_window",
            roomId: room.id,
            hasEgressWindow: true,
          },
        });
      }
    }
  }

  const egressTravelRules = activeRules.filter(
    (r) =>
      r.category === "egress" &&
      !r.appliesTo.includes("bedroom") &&
      r.thresholdInches > 12
  );
  const maxTravel =
    egressTravelRules.length > 0
      ? Math.min(...egressTravelRules.map((r) => r.thresholdInches))
      : 900;
  const egressPaths = computeEgressPaths(plan, maxTravel);

  for (const ep of egressPaths) {
    for (const rule of egressTravelRules) {
      totalChecks++;
      if (ep.lengthInches <= rule.thresholdInches) {
        passedChecks++;
      } else {
        const midPt = ep.points[Math.floor(ep.points.length / 2)] ?? ep.points[0];
        violations.push({
          id: `v-${rule.id}-${ep.roomId}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${ep.roomName}: Egress Travel Distance Exceeded`,
          category: "egress",
          severity: rule.severity,
          entityId: ep.roomId,
          entityName: ep.roomName,
          measuredValue: Math.round((ep.lengthInches / 12) * 10) / 10,
          requiredValue: Math.round((rule.thresholdInches / 12) * 10) / 10,
          unit: "ft",
          message: `A* exit travel path measures ${(ep.lengthInches / 12).toFixed(1)} ft — exceeds ${(rule.thresholdInches / 12).toFixed(0)} ft maximum.`,
          focusPoint: midPt,
          geometry: {
            type: "path",
            points: ep.points,
            lengthInches: ep.lengthInches,
            maxInches: rule.thresholdInches,
          },
        });
      }
    }
  }

  // 5. Minimum Habitable Room Area
  const areaRules = activeRules.filter((r) => r.category === "room_area");
  for (const room of plan.rooms) {
    const matching = areaRules.filter(
      (r) => r.appliesTo.includes(room.type) || r.appliesTo.includes("all_rooms")
    );
    if (matching.length === 0) continue;
    const areaSqFt = Math.round(polygonAreaSqFeet(room.polygon) * 10) / 10;

    for (const rule of matching) {
      totalChecks++;
      if (areaSqFt >= rule.thresholdInches) {
        passedChecks++;
      } else {
        const centroid = polygonCentroid(room.polygon);
        violations.push({
          id: `v-${rule.id}-${room.id}`,
          ruleId: rule.id,
          code: rule.code,
          title: `${room.name}: ${rule.title}`,
          category: "room_area",
          severity: rule.severity,
          entityId: room.id,
          entityName: room.name,
          measuredValue: areaSqFt,
          requiredValue: rule.thresholdInches,
          unit: "sqft",
          message: `Net floor area is ${areaSqFt.toFixed(1)} sq ft — below ${rule.thresholdInches} sq ft minimum.`,
          focusPoint: centroid,
          geometry: {
            type: "point",
            position: centroid,
          },
        });
      }
    }
  }

  // Sort critical before warning
  violations.sort((a, b) => {
    if (a.severity === b.severity) return a.code.localeCompare(b.code);
    return a.severity === "critical" ? -1 : 1;
  });

  const criticalCount = violations.filter((v) => v.severity === "critical").length;
  const warningCount = violations.filter((v) => v.severity === "warning").length;

  // Weighted compliance score (0 - 100)
  const penalty = criticalCount * 14 + warningCount * 6;
  const score =
    violations.length === 0
      ? 100
      : Math.max(8, Math.min(96, Math.round(100 - penalty)));

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    score,
    criticalCount,
    warningCount,
    passedChecks,
    totalChecks,
    computeTimeMs: Math.round((t1 - t0) * 100) / 100,
    violations,
    adaCircles,
    egressPaths,
    doorGeometries,
  };
}
