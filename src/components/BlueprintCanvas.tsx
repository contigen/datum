"use client";

import * as React from "react";
import { Minus, Moon, Plus, RotateCw, Sun, Undo2, X } from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { AuditReport, DoorType, FloorPlan, Point, Wall } from "@/lib/types";
import { applyPlanPatch } from "@/lib/geometry/patches";
import { computeExteriorWindows } from "@/lib/geometry/fixtures";
import {
  dist,
  formatInchesToFeetInches,
  polygonAreaSqFeet,
  polygonBoundingBox,
  polygonCentroid,
} from "@/lib/geometry/utils";
import { ArchitecturalFixtures } from "./ArchitecturalFixtures";
import { SiteContext } from "./SiteContext";
import { ViolationOverlay } from "./ViolationOverlay";
import { Button } from "@/components/ui/button";

interface BlueprintCanvasProps {
  report: AuditReport;
}

interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

interface WallDragState {
  wallId: string;
  isVertical: boolean;
  startWorld: Point;
  basePlan: FloorPlan;
  lastDx: number;
  lastDy: number;
}

/** Polygon quad for a wall segment with exact half-thickness miter extension */
function wallRectPath(wall: Wall): string {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return "";
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * (wall.thickness / 2);
  const ny = ux * (wall.thickness / 2);
  const ext = wall.thickness / 2;

  const sx = wall.start.x - ux * ext;
  const sy = wall.start.y - uy * ext;
  const ex = wall.end.x + ux * ext;
  const ey = wall.end.y + uy * ext;

  return `M ${(sx + nx).toFixed(2)} ${(sy + ny).toFixed(2)} L ${(ex + nx).toFixed(
    2
  )} ${(ey + ny).toFixed(2)} L ${(ex - nx).toFixed(2)} ${(ey - ny).toFixed(
    2
  )} L ${(sx - nx).toFixed(2)} ${(sy - ny).toFixed(2)} Z`;
}

/** Rectangular 1.75" architectural door leaf slab polygon */
function doorLeafRectPath(hinge: Point, openEnd: Point, leafThickness = 2.1): string {
  const dx = openEnd.x - hinge.x;
  const dy = openEnd.y - hinge.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.1) return "";
  const nx = (-dy / len) * (leafThickness / 2);
  const ny = (dx / len) * (leafThickness / 2);
  return `M ${(hinge.x + nx).toFixed(2)} ${(hinge.y + ny).toFixed(2)} L ${(
    openEnd.x + nx
  ).toFixed(2)} ${(openEnd.y + ny).toFixed(2)} L ${(openEnd.x - nx).toFixed(
    2
  )} ${(openEnd.y - ny).toFixed(2)} L ${(hinge.x - nx).toFixed(2)} ${(
    hinge.y - ny
  ).toFixed(2)} Z`;
}

/** Smooth SVG quarter-circle 90° swing arc */
function buildSmoothSwingArc(
  hinge: Point,
  closedEnd: Point,
  openEnd: Point,
  radius: number
): string {
  const v1x = closedEnd.x - hinge.x;
  const v1y = closedEnd.y - hinge.y;
  const v2x = openEnd.x - hinge.x;
  const v2y = openEnd.y - hinge.y;
  const cross = v1x * v2y - v1y * v2x;
  const sweepFlag = cross >= 0 ? 1 : 0;
  return `M ${closedEnd.x.toFixed(2)} ${closedEnd.y.toFixed(
    2
  )} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweepFlag} ${openEnd.x.toFixed(
    2
  )} ${openEnd.y.toFixed(2)}`;
}

/** Format inches as architectural feet-inches (`12'-0"`, `4'-6"`) */
function formatArchDim(inches: number): string {
  const rounded = Math.round(inches);
  const ft = Math.floor(rounded / 12);
  const rem = rounded % 12;
  if (ft <= 0) return `${rem}"`;
  return `${ft}'-${rem}"`;
}

/** Architectural dimension chain with 45-degree drafting ticks and witness gaps */
function ArchitecturalDimChain({
  stops,
  fixedCoord,
  vertical = false,
  isPaper = true,
  offsetDir = -1,
}: {
  stops: number[];
  fixedCoord: number;
  vertical?: boolean;
  isPaper?: boolean;
  offsetDir?: 1 | -1;
}) {
  const tick = 2.6;
  const lineCol = isPaper ? "#A1A1AA" : "#444E60";
  const extCol = isPaper ? "#D4D4D8" : "#2D3442";
  const tickCol = isPaper ? "#27272A" : "#8D97AA";
  const maskBg = isPaper ? "#FFFFFF" : "#0C0D10";
  const textCol = isPaper ? "#3F3F46" : "#97A1B3";

  if (stops.length < 2) return null;

  return (
    <g className="pointer-events-none">
      {/* Main continuous chain line */}
      {vertical ? (
        <line
          x1={fixedCoord}
          y1={stops[0]}
          x2={fixedCoord}
          y2={stops[stops.length - 1]}
          stroke={lineCol}
          strokeWidth={0.55}
        />
      ) : (
        <line
          x1={stops[0]}
          y1={fixedCoord}
          x2={stops[stops.length - 1]}
          y2={fixedCoord}
          stroke={lineCol}
          strokeWidth={0.55}
        />
      )}

      {/* Ticks + witness extension lines at each stop */}
      {stops.map((s, i) => (
        <g key={`stop-${i}`}>
          {vertical ? (
            <>
              <line
                x1={fixedCoord + offsetDir * 3.5}
                y1={s}
                x2={fixedCoord - offsetDir * 9}
                y2={s}
                stroke={extCol}
                strokeWidth={0.45}
              />
              <line
                x1={fixedCoord - tick}
                y1={s + tick}
                x2={fixedCoord + tick}
                y2={s - tick}
                stroke={tickCol}
                strokeWidth={0.95}
              />
            </>
          ) : (
            <>
              <line
                x1={s}
                y1={fixedCoord + offsetDir * 3.5}
                x2={s}
                y2={fixedCoord - offsetDir * 9}
                stroke={extCol}
                strokeWidth={0.45}
              />
              <line
                x1={s - tick}
                y1={fixedCoord + tick}
                x2={s + tick}
                y2={fixedCoord - tick}
                stroke={tickCol}
                strokeWidth={0.95}
              />
            </>
          )}
        </g>
      ))}

      {/* Segment dimension labels */}
      {stops.slice(0, -1).map((a, i) => {
        const b = stops[i + 1];
        const span = Math.abs(b - a);
        if (span < 16) return null;
        const mid = (a + b) / 2;
        const label = formatArchDim(span);
        const pillW = Math.min(span - 4, 34);

        return (
          <g
            key={`seg-${i}`}
            transform={
              vertical
                ? `translate(${fixedCoord}, ${mid}) rotate(-90)`
                : `translate(${mid}, ${fixedCoord})`
            }
          >
            <rect
              x={-pillW / 2}
              y={-4.8}
              width={pillW}
              height={9.6}
              rx={1.5}
              fill={maskBg}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill={textCol}
              fontSize={5.5}
              fontFamily="var(--font-geist-mono), monospace"
              fontWeight={500}
            >
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function BlueprintCanvas({ report }: BlueprintCanvasProps) {
  const plan = useDatumStore((s) => s.plan);
  const tool = useDatumStore((s) => s.tool);
  const canvasTheme = useDatumStore((s) => s.canvasTheme);
  const toggleCanvasTheme = useDatumStore((s) => s.toggleCanvasTheme);
  const snapInches = useDatumStore((s) => s.snapInches);
  const layers = useDatumStore((s) => s.layers);
  const selectedWallId = useDatumStore((s) => s.selectedWallId);
  const selectedDoorId = useDatumStore((s) => s.selectedDoorId);
  const selectedViolationId = useDatumStore((s) => s.selectedViolationId);
  const focusTarget = useDatumStore((s) => s.focusTarget);
  const fitViewNonce = useDatumStore((s) => s.fitViewNonce);
  const measurement = useDatumStore((s) => s.measurement);
  const actionToast = useDatumStore((s) => s.actionToast);

  const selectWall = useDatumStore((s) => s.selectWall);
  const selectDoor = useDatumStore((s) => s.selectDoor);
  const selectViolation = useDatumStore((s) => s.selectViolation);
  const applyPatch = useDatumStore((s) => s.applyPatch);
  const setMeasurement = useDatumStore((s) => s.setMeasurement);
  const dismissToast = useDatumStore((s) => s.dismissToast);

  const isPaper = canvasTheme === "paper";
  const containerRef = React.useRef<HTMLDivElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  const [view, setView] = React.useState<ViewTransform>({
    x: 90,
    y: 80,
    scale: 1.75,
  });
  const [cursorWorld, setCursorWorld] = React.useState<Point>({ x: 0, y: 0 });
  const [hoveredWallId, setHoveredWallId] = React.useState<string | null>(null);
  const [dragReadout, setDragReadout] = React.useState<{
    point: Point;
    label: string;
  } | null>(null);

  const panStateRef = React.useRef<{
    startClient: Point;
    startView: ViewTransform;
  } | null>(null);
  const wallDragRef = React.useRef<WallDragState | null>(null);
  const measuringRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    if (!actionToast) return;
    const timer = setTimeout(() => dismissToast(), 4500);
    return () => clearTimeout(timer);
  }, [actionToast, dismissToast]);

  const fitBlueprintToContainer = React.useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // Account for exterior dimension chains & landscaped site context
    const extraLeft = plan.occupancy === "commercial" ? 64 : 42;
    const extraRight = plan.occupancy === "commercial" ? 64 : 92;
    const extraTop = 44;
    const extraBottom = plan.occupancy === "commercial" ? 56 : 70;
    const totalW = plan.widthInches + extraLeft + extraRight;
    const totalH = plan.heightInches + extraTop + extraBottom;

    const pad = 28;
    const scaleX = (rect.width - pad * 2) / Math.max(120, totalW);
    const scaleY = (rect.height - pad * 2) / Math.max(120, totalH);
    const scale = Math.max(0.45, Math.min(3.1, Math.min(scaleX, scaleY)));
    const x = (rect.width - totalW * scale) / 2 + extraLeft * scale;
    const y = (rect.height - totalH * scale) / 2 + extraTop * scale;
    setView({ x, y, scale });
  }, [plan.widthInches, plan.heightInches, plan.occupancy]);

  React.useEffect(() => {
    fitBlueprintToContainer();
  }, [fitBlueprintToContainer, fitViewNonce, plan.id]);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      fitBlueprintToContainer();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitBlueprintToContainer]);

  React.useEffect(() => {
    if (!focusTarget) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setView((prev) => ({
      ...prev,
      x: rect.width / 2 - focusTarget.point.x * prev.scale,
      y: rect.height / 2 - focusTarget.point.y * prev.scale,
    }));
  }, [focusTarget]);

  const screenToWorld = React.useCallback(
    (clientX: number, clientY: number): Point => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x) / view.scale,
        y: (clientY - rect.top - view.y) / view.scale,
      };
    },
    [view]
  );

  const snapValue = React.useCallback(
    (val: number) => Math.round(val / snapInches) * snapInches,
    [snapInches]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.09 : 0.92;
    setView((prev) => {
      const nextScale = Math.max(0.4, Math.min(6.0, prev.scale * zoomFactor));
      const worldX = (pointerX - prev.x) / prev.scale;
      const worldY = (pointerY - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: pointerX - worldX * nextScale,
        y: pointerY - worldY * nextScale,
      };
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const world = screenToWorld(e.clientX, e.clientY);

    if (tool === "measure" && e.button === 0) {
      const snapped = { x: snapValue(world.x), y: snapValue(world.y) };
      measuringRef.current = true;
      setMeasurement({ start: snapped, end: snapped });
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      return;
    }

    selectWall(null);
    selectDoor(null);
    panStateRef.current = {
      startClient: { x: e.clientX, y: e.clientY },
      startView: view,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleWallPointerDown = (e: React.PointerEvent, wall: Wall) => {
    if (tool === "measure") return;
    e.stopPropagation();
    selectWall(wall.id);
    if (wall.isExterior || wall.locked) return;

    const world = screenToWorld(e.clientX, e.clientY);
    const isVertical =
      Math.abs(wall.end.x - wall.start.x) <= Math.abs(wall.end.y - wall.start.y);

    useDatumStore.temporal.getState().pause();

    wallDragRef.current = {
      wallId: wall.id,
      isVertical,
      startWorld: world,
      basePlan: useDatumStore.getState().plan,
      lastDx: 0,
      lastDy: 0,
    };

    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    setCursorWorld({
      x: Math.round(world.x),
      y: Math.round(world.y),
    });

    if (wallDragRef.current) {
      const drag = wallDragRef.current;
      const rawDx = drag.isVertical ? world.x - drag.startWorld.x : 0;
      const rawDy = drag.isVertical ? 0 : world.y - drag.startWorld.y;
      const dx = drag.isVertical ? snapValue(rawDx) : 0;
      const dy = drag.isVertical ? 0 : snapValue(rawDy);

      if (dx !== drag.lastDx || dy !== drag.lastDy) {
        drag.lastDx = dx;
        drag.lastDy = dy;
        const previewPlan = applyPlanPatch(drag.basePlan, {
          type: "move_wall",
          wallId: drag.wallId,
          dx,
          dy,
        });
        useDatumStore.setState({ plan: previewPlan });

        const movedWall = previewPlan.walls.find((w) => w.id === drag.wallId);
        if (movedWall) {
          const deltaVal = drag.isVertical ? dx : dy;
          const dirLabel = drag.isVertical
            ? deltaVal >= 0
              ? `+${deltaVal}" E`
              : `${deltaVal}" W`
            : deltaVal >= 0
            ? `+${deltaVal}" S`
            : `${deltaVal}" N`;
          setDragReadout({
            point: {
              x: (movedWall.start.x + movedWall.end.x) / 2,
              y: (movedWall.start.y + movedWall.end.y) / 2,
            },
            label: dirLabel,
          });
        }
      }
      return;
    }

    if (measuringRef.current && measurement) {
      setMeasurement({
        start: measurement.start,
        end: { x: snapValue(world.x), y: snapValue(world.y) },
      });
      return;
    }

    if (panStateRef.current) {
      const { startClient, startView } = panStateRef.current;
      setView({
        ...startView,
        x: startView.x + (e.clientX - startClient.x),
        y: startView.y + (e.clientY - startClient.y),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (wallDragRef.current) {
      const drag = wallDragRef.current;
      wallDragRef.current = null;
      setDragReadout(null);

      useDatumStore.setState({ plan: drag.basePlan });
      useDatumStore.temporal.getState().resume();
      if (drag.lastDx !== 0 || drag.lastDy !== 0) {
        applyPatch({
          type: "move_wall",
          wallId: drag.wallId,
          dx: drag.lastDx,
          dy: drag.lastDy,
        });
      }
    }

    if (measuringRef.current) {
      measuringRef.current = false;
    }

    if (panStateRef.current) {
      panStateRef.current = null;
    }

    if ((e.currentTarget as Element).hasPointerCapture?.(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }
  };

  const adjustZoom = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setView((prev) => {
      const nextScale = Math.max(0.4, Math.min(6.0, prev.scale * factor));
      const wx = (cx - prev.x) / prev.scale;
      const wy = (cy - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: cx - wx * nextScale,
        y: cy - wy * nextScale,
      };
    });
  };

  const selectedDoor = selectedDoorId
    ? plan.doors.find((d) => d.id === selectedDoorId) ?? null
    : null;

  const doorGeomMap = React.useMemo(
    () => new Map(report.doorGeometries.map((g) => [g.doorId, g])),
    [report.doorGeometries]
  );

  const exteriorWindows = React.useMemo(
    () => computeExteriorWindows(plan),
    [plan]
  );

  const adaCircleRoomIds = React.useMemo(
    () => new Set(report.adaCircles.map((c) => c.roomId)),
    [report.adaCircles]
  );

  // Derive real structural bay stops along North (x) and West (y) for inner dimension chains
  const northStops = React.useMemo(() => {
    const xs = new Set<number>([0, plan.widthInches]);
    for (const w of plan.walls) {
      if (w.isExterior) continue;
      if (Math.abs(w.start.x - w.end.x) < 1 && Math.min(w.start.y, w.end.y) <= 2) {
        xs.add(Math.round(w.start.x));
      }
    }
    return Array.from(xs).sort((a, b) => a - b);
  }, [plan.walls, plan.widthInches]);

  const westStops = React.useMemo(() => {
    const ys = new Set<number>([0, plan.heightInches]);
    for (const w of plan.walls) {
      if (w.isExterior) continue;
      if (Math.abs(w.start.y - w.end.y) < 1 && Math.min(w.start.x, w.end.x) <= 2) {
        ys.add(Math.round(w.start.y));
      }
    }
    return Array.from(ys).sort((a, b) => a - b);
  }, [plan.walls, plan.heightInches]);

  const measureLen = measurement ? dist(measurement.start, measurement.end) : 0;
  const scaleBarFeet = view.scale < 1.1 ? 8 : 4;
  const scaleBarPx = Math.round(scaleBarFeet * 12 * view.scale);
  const totalSqFt = Math.round((plan.widthInches * plan.heightInches) / 144);

  // Pure monochrome architectural drafting palette (AutoCAD / Revit / Meltflex)
  const slabBg = isPaper ? "#FFFFFF" : "#12151C";
  const wallOuterStroke = isPaper ? "#000000" : "#E2E8F0";
  const wallExteriorFill = isPaper ? "#000000" : "#1E2533";
  const wallInteriorFill = isPaper ? "#111111" : "#2D3647";
  const roomTitleCol = isPaper ? "#18181B" : "#D1D8E6";
  const roomSubCol = isPaper ? "#71717A" : "#6B778C";

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 overflow-hidden select-none transition-colors duration-200 ${
        isPaper ? "bg-white" : "bg-[#0C0D10]"
      }`}
    >
      <svg
        ref={svgRef}
        id="datum-blueprint-svg"
        className={`size-full touch-none ${
          tool === "measure"
            ? "cursor-crosshair"
            : "cursor-grab active:cursor-grabbing"
        }`}
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          {/* Subtle architectural 12" dot drafting grid */}
          <pattern id="cad-dot-grid" width={12} height={12} patternUnits="userSpaceOnUse">
            <circle
              cx={0.6}
              cy={0.6}
              r={0.5}
              fill={isPaper ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.08)"}
            />
          </pattern>

          {/* 4-foot structural grid */}
          <pattern id="cad-bay-grid" width={48} height={48} patternUnits="userSpaceOnUse">
            <rect width={48} height={48} fill="url(#cad-dot-grid)" />
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              stroke={isPaper ? "rgba(15,23,42,0.035)" : "rgba(255,255,255,0.03)"}
              strokeWidth={0.55}
            />
          </pattern>

          {/* Architectural 45° Exterior Wall Poché Hatch */}
          <pattern
            id="cad-wall-poche"
            width={4}
            height={4}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width={4} height={4} fill={isPaper ? "#181C24" : "#1E2533"} />
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={4}
              stroke={isPaper ? "#475569" : "#64748B"}
              strokeWidth={0.95}
            />
          </pattern>

          {/* Multi-Tone Staggered Warm Oak Hardwood Planks */}
          <pattern id="cad-wood-hatch" width={56} height={15} patternUnits="userSpaceOnUse">
            {isPaper ? (
              <>
                <rect x={0} y={0} width={30} height={7.5} fill="#F5EFE3" />
                <rect x={30} y={0} width={26} height={7.5} fill="#EFE6D6" />
                <rect x={0} y={7.5} width={18} height={7.5} fill="#EBE1CE" />
                <rect x={18} y={7.5} width={38} height={7.5} fill="#F7F2E7" />
              </>
            ) : (
              <rect width={56} height={15} fill="none" />
            )}
            <line
              x1={0}
              y1={7.5}
              x2={56}
              y2={7.5}
              stroke={isPaper ? "rgba(145,112,72,0.18)" : "rgba(255,255,255,0.03)"}
              strokeWidth={0.45}
            />
            <line
              x1={0}
              y1={15}
              x2={56}
              y2={15}
              stroke={isPaper ? "rgba(145,112,72,0.18)" : "rgba(255,255,255,0.03)"}
              strokeWidth={0.45}
            />
            <line
              x1={30}
              y1={0}
              x2={30}
              y2={7.5}
              stroke={isPaper ? "rgba(145,112,72,0.16)" : "rgba(255,255,255,0.02)"}
              strokeWidth={0.45}
            />
            <line
              x1={18}
              y1={7.5}
              x2={18}
              y2={15}
              stroke={isPaper ? "rgba(145,112,72,0.16)" : "rgba(255,255,255,0.02)"}
              strokeWidth={0.45}
            />
          </pattern>

          {/* Wet-Room Travertine Ceramic Tile Grid (Bathrooms & Kitchens) */}
          <pattern id="cad-tile-hatch" width={10} height={10} patternUnits="userSpaceOnUse">
            <path
              d="M 10 0 L 0 0 0 10"
              fill="none"
              stroke={isPaper ? "rgba(100,116,139,0.15)" : "rgba(255,255,255,0.045)"}
              strokeWidth={0.5}
            />
          </pattern>

          {/* Diagonal Redline Hatch for Non-Compliant ADA Clearance */}
          <pattern
            id="cad-redline-hatch"
            width={6}
            height={6}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={6}
              stroke="#DC2626"
              strokeOpacity={isPaper ? 0.14 : 0.16}
              strokeWidth={1}
            />
          </pattern>

          {/* Soft directional architectural wall shadow cast onto floor */}
          <filter id="wall-cast-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow
              dx={2.2}
              dy={3.0}
              stdDeviation={2.2}
              floodColor="#0F172A"
              floodOpacity={isPaper ? 0.17 : 0.45}
            />
          </filter>

          {/* Soft furniture contact shadow */}
          <filter id="furn-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow
              dx={1.0}
              dy={1.6}
              stdDeviation={1.2}
              floodColor="#0F172A"
              floodOpacity={0.12}
            />
          </filter>

          <filter id="slab-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow
              dx={0}
              dy={4}
              stdDeviation={8}
              floodColor="#0F172A"
              floodOpacity={isPaper ? 0.09 : 0.55}
            />
          </filter>
        </defs>

        <g transform={`translate(${view.x}, ${view.y}) scale(${view.scale})`}>
          {/* Architectural Grid (shown in Dark CAD mode; Paper mode stays pure white like Meltflex/Revit sheets) */}
          {layers.grid && !isPaper && (
            <rect
              x={-1600}
              y={-1600}
              width={plan.widthInches + 3200}
              height={plan.heightInches + 3200}
              fill="url(#cad-bay-grid)"
            />
          )}

          {/* Exterior Site Context (Porch, Steps, Patio Deck, Sidewalk, Trees) */}
          {layers.fixtures && <SiteContext plan={plan} isPaper={isPaper} />}

          {/* Building Floor Slab (Flat crisp drafting paper — zero drop shadows) */}
          <rect
            x={0}
            y={0}
            width={plan.widthInches}
            height={plan.heightInches}
            fill={slabBg}
          />

          {/* Clean Monochrome Room Fills (Pure White Living/Bed, Subtle Grey Wet Zones) */}
          {plan.rooms.map((room) => {
            const pts = room.polygon.map((p) => `${p.x},${p.y}`).join(" ");
            const isWet = room.type === "bathroom" || room.type === "kitchen";

            const baseFill = isPaper
              ? isWet
                ? "#F2F3F5"
                : "#FFFFFF"
              : isWet
              ? "#151923"
              : "#12151C";

            return <polygon key={`floor-${room.id}`} points={pts} fill={baseFill} />;
          })}

          {/* Architectural CAD Line-Art Fixtures */}
          {layers.fixtures && (
            <ArchitecturalFixtures plan={plan} printLightMode={isPaper} />
          )}

          {/* TWO-PASS SEAMLESS SOLID BLACK ARCHITECTURAL WALLS */}
          <g className="pointer-events-none">
            {plan.walls.map((wall) => (
              <path
                key={`wall-out-${wall.id}`}
                d={wallRectPath(wall)}
                fill={wallOuterStroke}
                stroke={wallOuterStroke}
                strokeWidth={wall.isExterior ? 1.4 : 1.0}
                strokeLinejoin="miter"
              />
            ))}
          </g>
          <g className="pointer-events-none">
            {plan.walls.map((wall) => (
              <path
                key={`wall-fill-${wall.id}`}
                d={wallRectPath(wall)}
                fill={wall.isExterior ? wallExteriorFill : wallInteriorFill}
                stroke="none"
              />
            ))}
          </g>

          {/* Interactive Movable Interior Partitions */}
          {plan.walls.map((wall) => {
            const isVertical =
              Math.abs(wall.end.x - wall.start.x) <=
              Math.abs(wall.end.y - wall.start.y);
            const isMovable = !wall.isExterior && !wall.locked;
            const isHovered =
              hoveredWallId === wall.id && isMovable && tool === "select";
            const isSelected = selectedWallId === wall.id;
            const wallLen = Math.round(dist(wall.start, wall.end));
            const midX = (wall.start.x + wall.end.x) / 2;
            const midY = (wall.start.y + wall.end.y) / 2;

            return (
              <g
                key={`wall-int-${wall.id}`}
                data-wall-id={wall.id}
                onPointerEnter={() => setHoveredWallId(wall.id)}
                onPointerLeave={() =>
                  setHoveredWallId((cur) => (cur === wall.id ? null : cur))
                }
                onPointerDown={(e) => handleWallPointerDown(e, wall)}
                style={{
                  cursor:
                    tool === "measure"
                      ? "crosshair"
                      : isMovable
                      ? isVertical
                        ? "ew-resize"
                        : "ns-resize"
                      : "default",
                }}
              >
                {isMovable && (
                  <line
                    x1={wall.start.x}
                    y1={wall.start.y}
                    x2={wall.end.x}
                    y2={wall.end.y}
                    stroke="transparent"
                    strokeWidth={14}
                  />
                )}

                {(isHovered || isSelected) && (
                  <>
                    <path
                      d={wallRectPath(wall)}
                      fill="rgba(2, 132, 199, 0.3)"
                      stroke="#0284C7"
                      strokeWidth={1.1}
                    />
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={isVertical ? -2.8 : -8.5}
                        y={isVertical ? -8.5 : -2.8}
                        width={isVertical ? 5.6 : 17}
                        height={isVertical ? 17 : 5.6}
                        rx={2}
                        fill={isPaper ? "#FFFFFF" : "#0C0D10"}
                        stroke="#0284C7"
                        strokeWidth={0.95}
                      />
                      <text
                        x={isVertical ? 10 : 0}
                        y={isVertical ? 0 : -9}
                        textAnchor={isVertical ? "start" : "middle"}
                        dominantBaseline="central"
                        fill={isPaper ? "#0369A1" : "#7DD3FC"}
                        fontSize={5.5}
                        fontFamily="var(--font-geist-mono), monospace"
                        fontWeight={600}
                      >
                        {formatArchDim(wallLen)}
                      </text>
                    </g>
                  </>
                )}
              </g>
            );
          })}

          {/* Architectural Double-Glazed Exterior Windows */}
          {exteriorWindows.map((win) => {
            const isHoriz = Math.abs(win.y2 - win.y1) < 0.1;
            const glassColor = win.isEgress
              ? "#059669"
              : isPaper
              ? "#334155"
              : "#94A3B8";
            const jambColor = isPaper ? "#111317" : "#DCE3EE";
            const midX = (win.x1 + win.x2) / 2;
            const midY = (win.y1 + win.y2) / 2;

            return (
              <g key={win.id} className="pointer-events-none">
                <line
                  x1={win.x1}
                  y1={win.y1}
                  x2={win.x2}
                  y2={win.y2}
                  stroke={slabBg}
                  strokeWidth={7.8}
                />
                {isHoriz ? (
                  <>
                    <line x1={win.x1} y1={win.y1 - 3.3} x2={win.x2} y2={win.y2 - 3.3} stroke={jambColor} strokeWidth={0.5} strokeOpacity={0.55} />
                    <line x1={win.x1} y1={win.y1 + 3.3} x2={win.x2} y2={win.y2 + 3.3} stroke={jambColor} strokeWidth={0.5} strokeOpacity={0.55} />
                    <line x1={win.x1} y1={win.y1 - 3.5} x2={win.x1} y2={win.y1 + 3.5} stroke={jambColor} strokeWidth={1.1} />
                    <line x1={win.x2} y1={win.y2 - 3.5} x2={win.x2} y2={win.y2 + 3.5} stroke={jambColor} strokeWidth={1.1} />
                    <line x1={midX} y1={win.y1 - 2.2} x2={midX} y2={win.y1 + 2.2} stroke={glassColor} strokeWidth={0.8} />
                    <line x1={win.x1} y1={win.y1 - 1.1} x2={win.x2} y2={win.y2 - 1.1} stroke={glassColor} strokeWidth={0.9} />
                    <line x1={win.x1} y1={win.y1 + 1.1} x2={win.x2} y2={win.y2 + 1.1} stroke={glassColor} strokeWidth={0.9} />
                  </>
                ) : (
                  <>
                    <line x1={win.x1 - 3.3} y1={win.y1} x2={win.x2 - 3.3} y2={win.y2} stroke={jambColor} strokeWidth={0.5} strokeOpacity={0.55} />
                    <line x1={win.x1 + 3.3} y1={win.y1} x2={win.x2 + 3.3} y2={win.y2} stroke={jambColor} strokeWidth={0.5} strokeOpacity={0.55} />
                    <line x1={win.x1 - 3.5} y1={win.y1} x2={win.x1 + 3.5} y2={win.y1} stroke={jambColor} strokeWidth={1.1} />
                    <line x1={win.x2 - 3.5} y1={win.y2} x2={win.x2 + 3.5} y2={win.y2} stroke={jambColor} strokeWidth={1.1} />
                    <line x1={win.x1 - 2.2} y1={midY} x2={win.x1 + 2.2} y2={midY} stroke={glassColor} strokeWidth={0.8} />
                    <line x1={win.x1 - 1.1} y1={win.y1} x2={win.x2 - 1.1} y2={win.y2} stroke={glassColor} strokeWidth={0.9} />
                    <line x1={win.x1 + 1.1} y1={win.y1} x2={win.x2 + 1.1} y2={win.y2} stroke={glassColor} strokeWidth={0.9} />
                  </>
                )}
              </g>
            );
          })}

          {/* Architectural Doors (Jamb Stops, Double-Line 1.75" Slab, Thin Continuous 90° Arc) */}
          {plan.doors.map((door) => {
            const geom = doorGeomMap.get(door.id);
            if (!geom) return null;
            const isSelected = selectedDoorId === door.id;
            const hasViolation = report.violations.some(
              (v) => v.entityId === door.id
            );
            const leafColor = isSelected
              ? "#0284C7"
              : hasViolation
              ? "#DC2626"
              : door.isExit
              ? "#059669"
              : isPaper
              ? "#111317"
              : "#E2E8F0";
            const arcColor = isSelected
              ? "#0284C7"
              : hasViolation
              ? "#DC2626"
              : door.isExit
              ? "#059669"
              : isPaper
              ? "#64748B"
              : "#586377";

            const smoothArc =
              door.type === "hinged"
                ? buildSmoothSwingArc(
                    geom.hingePoint,
                    geom.jambEnd,
                    geom.leafEndOpen,
                    door.width
                  )
                : "";

            return (
              <g
                key={door.id}
                data-door-id={door.id}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  if (tool === "measure") return;
                  e.stopPropagation();
                  selectDoor(door.id);
                }}
              >
                <line
                  x1={geom.jambStart.x}
                  y1={geom.jambStart.y}
                  x2={geom.jambEnd.x}
                  y2={geom.jambEnd.y}
                  stroke={slabBg}
                  strokeWidth={8.4}
                />
                <line
                  x1={geom.jambStart.x}
                  y1={geom.jambStart.y}
                  x2={geom.jambEnd.x}
                  y2={geom.jambEnd.y}
                  stroke="transparent"
                  strokeWidth={15}
                />

                {/* Jamb casing stops */}
                <rect
                  x={geom.jambStart.x - 1.6}
                  y={geom.jambStart.y - 1.6}
                  width={3.2}
                  height={3.2}
                  fill={leafColor}
                />
                <rect
                  x={geom.jambEnd.x - 1.6}
                  y={geom.jambEnd.y - 1.6}
                  width={3.2}
                  height={3.2}
                  fill={leafColor}
                />

                {door.type === "hinged" ? (
                  <>
                    {/* Crisp hairline 90° quarter-circle swing arc */}
                    {layers.doorSwings && smoothArc && (
                      <path
                        d={smoothArc}
                        fill="none"
                        stroke={arcColor}
                        strokeWidth={0.65}
                        strokeOpacity={0.78}
                      />
                    )}
                    {/* True double-line 1.75" architectural door leaf slab */}
                    <path
                      d={doorLeafRectPath(geom.hingePoint, geom.leafEndOpen, 2.2)}
                      fill={isPaper ? "#FFFFFF" : "#151922"}
                      stroke={leafColor}
                      strokeWidth={0.95}
                    />
                  </>
                ) : (
                  /* Pocket / Sliding door recessed in wall cavity */
                  <line
                    x1={geom.jambStart.x}
                    y1={geom.jambStart.y}
                    x2={geom.jambEnd.x}
                    y2={geom.jambEnd.y}
                    stroke={leafColor}
                    strokeWidth={1.8}
                    strokeDasharray="4 2"
                  />
                )}

                {door.isExit && (
                  <g
                    transform={`translate(${
                      (geom.jambStart.x + geom.jambEnd.x) / 2
                    }, ${(geom.jambStart.y + geom.jambEnd.y) / 2})`}
                  >
                    <rect
                      x={-11.5}
                      y={-5}
                      width={23}
                      height={10}
                      rx={2}
                      fill={isPaper ? "#ECFDF5" : "#0A1713"}
                      stroke="#059669"
                      strokeWidth={0.7}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isPaper ? "#047857" : "#34D399"}
                      fontSize={4.9}
                      fontFamily="var(--font-geist-mono), monospace"
                      fontWeight={700}
                    >
                      EXIT
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Room Labels Placed in Unobstructed Open Floor Space (Zero Furniture Overlap) */}
          {plan.rooms.map((room) => {
            const centroid = polygonCentroid(room.polygon);
            const bbox = polygonBoundingBox(room.polygon);
            const sqFt = Math.round(polygonAreaSqFeet(room.polygon));
            const hasAda = adaCircleRoomIds.has(room.id) && layers.adaCircles;

            // Anchor each room label in clean open floor space away from furniture & rugs
            let labelX = centroid.x;
            let labelY = centroid.y - 3.5;

            if (hasAda) {
              labelY = bbox.maxY - 12;
            } else if (room.type === "corridor") {
              labelX = bbox.minX + bbox.width * 0.42;
              labelY = centroid.y - 2;
            } else if (room.type === "living") {
              labelY = bbox.maxY - 26;
            } else if (room.type === "bedroom") {
              labelX = bbox.minX + bbox.width * 0.65;
              labelY = bbox.maxY - 22;
            } else if (room.type === "kitchen") {
              labelX = bbox.minX + Math.min(46, bbox.width * 0.4);
              labelY = bbox.minY + 44;
            } else if (room.type === "dining" && plan.occupancy === "residential") {
              labelX = bbox.minX + bbox.width * 0.46;
              labelY = bbox.minY + 34;
            } else if (room.type === "dining" && plan.occupancy === "commercial") {
              labelX = bbox.minX + 108;
              labelY = centroid.y - 4;
            }

            return (
              <g key={`label-${room.id}`} className="pointer-events-none">
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  fill={roomTitleCol}
                  stroke={isPaper ? "#FFFFFF" : slabBg}
                  strokeWidth={2.6}
                  paintOrder="stroke"
                  fontSize={hasAda ? 5.1 : 6}
                  fontWeight={700}
                  letterSpacing="0.08em"
                  className="uppercase"
                >
                  {room.name}
                  {hasAda && layers.dimensions ? ` · ${sqFt} SF` : ""}
                </text>
                {layers.dimensions && !hasAda && (
                  <text
                    x={labelX}
                    y={labelY + 7.2}
                    textAnchor="middle"
                    fill={roomSubCol}
                    stroke={isPaper ? "#FFFFFF" : slabBg}
                    strokeWidth={2.2}
                    paintOrder="stroke"
                    fontSize={4.6}
                    fontFamily="var(--font-geist-mono), monospace"
                  >
                    {formatArchDim(bbox.width)} × {formatArchDim(bbox.height)} · {sqFt} SF
                    {room.type === "bedroom" && room.hasEgressWindow ? " · EGRESS ✓" : ""}
                  </text>
                )}
              </g>
            );
          })}

          {/* Two-Tier Architectural Dimension Chains (Inner Wall Bays + Outer Overall) */}
          {layers.dimensions && (
            <g>
              {northStops.length > 2 && (
                <ArchitecturalDimChain
                  stops={northStops}
                  fixedCoord={-14}
                  isPaper={isPaper}
                  offsetDir={-1}
                />
              )}
              <ArchitecturalDimChain
                stops={[0, plan.widthInches]}
                fixedCoord={northStops.length > 2 ? -28 : -16}
                isPaper={isPaper}
                offsetDir={-1}
              />

              {westStops.length > 2 && (
                <ArchitecturalDimChain
                  stops={westStops}
                  fixedCoord={-14}
                  vertical
                  isPaper={isPaper}
                  offsetDir={-1}
                />
              )}
              <ArchitecturalDimChain
                stops={[0, plan.heightInches]}
                fixedCoord={westStops.length > 2 ? -28 : -18}
                vertical
                isPaper={isPaper}
                offsetDir={-1}
              />
            </g>
          )}

          {/* Architectural Drawing Sheet Caption Block (Bottom-Left Under Plan) */}
          {layers.dimensions && (
            <g
              transform={`translate(0, ${plan.heightInches + 24})`}
              className="pointer-events-none"
            >
              <line
                x1={0}
                y1={-7}
                x2={120}
                y2={-7}
                stroke={isPaper ? "#1E293B" : "#475569"}
                strokeWidth={0.9}
              />
              <text
                x={0}
                y={1}
                fill={isPaper ? "#0F172A" : "#D4DBE7"}
                fontSize={6.2}
                fontWeight={700}
                letterSpacing="0.06em"
                className="uppercase"
              >
                {plan.name} — LEVEL 01
              </text>
              <text
                x={0}
                y={9}
                fill={isPaper ? "#64748B" : "#64748B"}
                fontSize={4.8}
                fontFamily="var(--font-geist-mono), monospace"
              >
                {totalSqFt.toLocaleString()} SQ FT · SCALE 1/4&quot; = 1&apos;-0&quot;
              </text>
            </g>
          )}

          {/* Synced Numbered Architectural Redlines */}
          <ViolationOverlay
            report={report}
            layers={layers}
            selectedViolationId={selectedViolationId}
            printLightMode={isPaper}
            onSelectViolation={(vId) => {
              const found = report.violations.find((v) => v.id === vId);
              if (found) selectViolation(found.id, found.focusPoint);
            }}
          />

          {/* Live Wall Drag Delta Callout */}
          {dragReadout && (
            <g
              transform={`translate(${dragReadout.point.x}, ${
                dragReadout.point.y - 16
              })`}
              className="pointer-events-none"
            >
              <rect
                x={-24}
                y={-8}
                width={48}
                height={16}
                rx={3}
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth={0.9}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill="#E0F2FE"
                fontSize={6.5}
                fontFamily="var(--font-geist-mono), monospace"
                fontWeight={600}
              >
                {dragReadout.label}
              </text>
            </g>
          )}

          {/* Live Measure (M) Dimension Line */}
          {measurement && measureLen > 0.5 && (
            <g className="pointer-events-none">
              <line
                x1={measurement.start.x}
                y1={measurement.start.y}
                x2={measurement.end.x}
                y2={measurement.end.y}
                stroke="#0284C7"
                strokeWidth={1.3}
                strokeDasharray="4 2"
              />
              <circle cx={measurement.start.x} cy={measurement.start.y} r={2.5} fill="#0284C7" />
              <circle cx={measurement.end.x} cy={measurement.end.y} r={2.5} fill="#0284C7" />
              <g
                transform={`translate(${
                  (measurement.start.x + measurement.end.x) / 2
                }, ${(measurement.start.y + measurement.end.y) / 2 - 12})`}
              >
                <rect
                  x={-42}
                  y={-8}
                  width={84}
                  height={16}
                  rx={3}
                  fill="#0F172A"
                  stroke="#38BDF8"
                  strokeWidth={0.85}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#E0F2FE"
                  fontSize={6.4}
                  fontFamily="var(--font-geist-mono), monospace"
                  fontWeight={600}
                >
                  {formatInchesToFeetInches(measureLen)} · {measureLen.toFixed(1)}&quot;
                </text>
              </g>
            </g>
          )}
        </g>
      </svg>

      {/* Top-Right Sheet Theme Toggle (Paper / Dark CAD) */}
      <div className="no-print absolute top-3.5 right-3.5 z-10 flex items-center rounded-md border border-black/10 bg-[#111318]/92 p-0.5 text-[11px] shadow-md backdrop-blur-md">
        <button
          type="button"
          onClick={() => !isPaper && toggleCanvasTheme()}
          className={`flex items-center gap-1 rounded px-2 py-1 transition-colors cursor-pointer ${
            isPaper
              ? "bg-white/[0.14] font-medium text-white"
              : "text-[#8B93A3] hover:text-white"
          }`}
        >
          <Sun className="size-3" />
          Paper
        </button>
        <button
          type="button"
          onClick={() => isPaper && toggleCanvasTheme()}
          className={`flex items-center gap-1 rounded px-2 py-1 transition-colors cursor-pointer ${
            !isPaper
              ? "bg-white/[0.14] font-medium text-white"
              : "text-[#8B93A3] hover:text-white"
          }`}
        >
          <Moon className="size-3" />
          Dark
        </button>
      </div>

      {/* Floating Inline Door Quick-Edit Bar */}
      {selectedDoor && (
        <div className="no-print absolute top-3.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#14171D]/95 px-3 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <div className="flex items-center gap-2 pr-1">
            <span className="text-xs font-medium text-white">
              {selectedDoor.label ?? selectedDoor.id}
            </span>
            <span className="font-mono text-[11px] text-[#8B93A3]">
              {selectedDoor.width - (selectedDoor.type === "hinged" ? 2 : 1)}&quot; clear
            </span>
          </div>

          <div className="h-4 w-px bg-white/[0.1]" />

          <div className="flex items-center gap-0.5 rounded bg-white/[0.04] p-0.5">
            {[28, 30, 32, 34, 36].map((w) => (
              <button
                key={w}
                onClick={() =>
                  applyPatch({
                    type: "update_door",
                    doorId: selectedDoor.id,
                    patch: { width: w },
                  })
                }
                className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] transition-colors cursor-pointer ${
                  selectedDoor.width === w
                    ? "bg-[#F2F4F8] text-[#0A0B0E] font-semibold"
                    : "text-[#9AA3B2] hover:text-white"
                }`}
              >
                {w}&quot;
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-white/[0.1]" />

          <div className="flex items-center gap-0.5 rounded bg-white/[0.04] p-0.5">
            {(["hinged", "pocket", "sliding"] as DoorType[]).map((t) => (
              <button
                key={t}
                onClick={() =>
                  applyPatch({
                    type: "update_door",
                    doorId: selectedDoor.id,
                    patch: { type: t },
                  })
                }
                className={`rounded px-2 py-0.5 text-[11px] capitalize transition-colors cursor-pointer ${
                  selectedDoor.type === t
                    ? "bg-white/[0.12] text-white font-medium"
                    : "text-[#8B93A3] hover:text-white"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {selectedDoor.type === "hinged" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() =>
                applyPatch({
                  type: "update_door",
                  doorId: selectedDoor.id,
                  patch: { swingSide: selectedDoor.swingSide === 1 ? -1 : 1 },
                })
              }
            >
              <RotateCw className="size-3" />
              Flip
            </Button>
          )}

          <button
            onClick={() => selectDoor(null)}
            className="rounded p-1 text-[#7A8394] hover:bg-white/[0.06] hover:text-white cursor-pointer"
            aria-label="Close door toolbar"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Measure Mode Status Pill */}
      {tool === "measure" && (
        <div className="no-print absolute top-3.5 left-3.5 z-10 flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#14171D]/92 px-2.5 py-1 text-[11px] text-[#D7DCE5] backdrop-blur-sm">
          <span className="size-1.5 rounded-full bg-sky-400" />
          <span>Drag to measure distance</span>
          {measurement && (
            <button
              onClick={() => setMeasurement(null)}
              className="ml-1 font-mono text-[10px] text-[#8B93A3] hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Undoable Action Feedback Toast */}
      {actionToast && (
        <div className="no-print absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#14171D]/95 px-3 py-1.5 text-xs text-[#E4E8F0] shadow-xl backdrop-blur-md">
          <span>{actionToast.message}</span>
          {actionToast.canUndo && (
            <button
              type="button"
              onClick={() => {
                useDatumStore.temporal.getState().undo();
                dismissToast();
              }}
              className="flex items-center gap-1 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10.5px] text-white hover:bg-white/[0.15] cursor-pointer"
            >
              <Undo2 className="size-2.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            className="text-[#7A8394] hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      {/* Bottom-Left CAD Coordinates & Zoom HUD */}
      <div className="no-print absolute bottom-3.5 left-3.5 z-10 flex items-center gap-2 rounded-md border border-black/10 bg-[#111318]/92 px-2.5 py-1 font-mono text-[11px] text-[#9AA3B2] shadow-md backdrop-blur-md">
        <span className="text-[#5E6778]">X</span>
        <span className="w-9 text-right tabular-nums text-[#E4E8F0]">
          {cursorWorld.x}&quot;
        </span>
        <span className="text-[#5E6778]">Y</span>
        <span className="w-9 text-right tabular-nums text-[#E4E8F0]">
          {cursorWorld.y}&quot;
        </span>

        <span className="h-3 w-px bg-white/[0.08]" />

        <span className="text-[#8B93A3]">Snap {snapInches}&quot;</span>

        <span className="h-3 w-px bg-white/[0.08]" />

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => adjustZoom(0.85)}
            className="rounded p-0.5 text-[#7A8394] hover:bg-white/[0.06] hover:text-white cursor-pointer"
            aria-label="Zoom out"
          >
            <Minus className="size-3" />
          </button>
          <span className="w-9 text-center tabular-nums text-[#E4E8F0]">
            {Math.round(view.scale * 50)}%
          </span>
          <button
            onClick={() => adjustZoom(1.18)}
            className="rounded p-0.5 text-[#7A8394] hover:bg-white/[0.06] hover:text-white cursor-pointer"
            aria-label="Zoom in"
          >
            <Plus className="size-3" />
          </button>
        </div>
      </div>

      {/* Bottom-Right Architectural Graphic Scale Bar + North Arrow */}
      <div className="no-print pointer-events-none absolute right-4 bottom-3.5 z-10 hidden items-end gap-3.5 opacity-85 sm:flex">
        <div className="flex flex-col items-end gap-1">
          <div
            className={`flex items-center justify-between font-mono text-[9px] ${
              isPaper ? "text-slate-700" : "text-[#7A8394]"
            }`}
            style={{ width: Math.max(48, Math.min(180, scaleBarPx)) }}
          >
            <span>0</span>
            <span>{scaleBarFeet / 2}&apos;</span>
            <span>{scaleBarFeet}&apos;</span>
          </div>
          <div
            className={`flex h-[4px] overflow-hidden border ${
              isPaper ? "border-slate-800/70" : "border-white/25"
            }`}
            style={{ width: Math.max(48, Math.min(180, scaleBarPx)) }}
          >
            <div className={isPaper ? "w-1/2 bg-slate-900" : "w-1/2 bg-white/55"} />
            <div className="w-1/2 bg-transparent" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <svg
            viewBox="0 0 16 20"
            className={`h-4 w-3 ${isPaper ? "text-slate-900" : "text-[#9AA3B2]"}`}
            fill="none"
          >
            <path d="M8 1L12.5 14L8 11.5L3.5 14L8 1Z" fill="currentColor" fillOpacity={0.9} />
          </svg>
          <span
            className={`font-mono text-[8px] font-semibold tracking-wider ${
              isPaper ? "text-slate-800" : "text-[#7A8394]"
            }`}
          >
            N
          </span>
        </div>
      </div>
    </div>
  );
}
