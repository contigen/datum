"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  DraftingCompass,
  FileCheck2,
  Moon,
  Scale,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { PRESETS, RESIDENTIAL_ADU_PRESET } from "@/lib/presets";
import { DEFAULT_CODE_RULES } from "@/lib/rules/defaultRules";
import { runDeterministicAudit } from "@/lib/geometry/engine";
import { applyPlanPatch, applyPlanPatches } from "@/lib/geometry/patches";
import { computeExteriorWindows } from "@/lib/geometry/fixtures";
import {
  formatInchesToFeetInches,
  polygonAreaSqFeet,
  polygonCentroid,
} from "@/lib/geometry/utils";
import type { FloorPlan, Point, Wall } from "@/lib/types";
import { ArchitecturalFixtures } from "./ArchitecturalFixtures";
import { SiteContext } from "./SiteContext";
import { Button } from "@/components/ui/button";

function wallQuad(wall: Wall): string {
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
  return `M ${(sx + nx).toFixed(1)} ${(sy + ny).toFixed(1)} L ${(ex + nx).toFixed(
    1
  )} ${(ey + ny).toFixed(1)} L ${(ex - nx).toFixed(1)} ${(ey - ny).toFixed(
    1
  )} L ${(sx - nx).toFixed(1)} ${(sy - ny).toFixed(1)} Z`;
}

function doorArc(
  hinge: Point,
  closedEnd: Point,
  openEnd: Point,
  radius: number
): string {
  const cross =
    (closedEnd.x - hinge.x) * (openEnd.y - hinge.y) -
    (closedEnd.y - hinge.y) * (openEnd.x - hinge.x);
  return `M ${closedEnd.x.toFixed(1)} ${closedEnd.y.toFixed(
    1
  )} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 0 ${
    cross >= 0 ? 1 : 0
  } ${openEnd.x.toFixed(1)} ${openEnd.y.toFixed(1)}`;
}

/** Crisp architectural SVG preview rendered directly from real FloorPlan geometry */
function LiveArchitecturalPreview({
  plan,
  paper = false,
  compact = false,
}: {
  plan: FloorPlan;
  paper?: boolean;
  compact?: boolean;
}) {
  const report = React.useMemo(
    () => runDeterministicAudit(plan, DEFAULT_CODE_RULES),
    [plan]
  );
  const windows = React.useMemo(() => computeExteriorWindows(plan), [plan]);
  const doorGeomMap = React.useMemo(
    () => new Map(report.doorGeometries.map((g) => [g.doorId, g])),
    [report.doorGeometries]
  );

  const padX = compact ? 36 : 56;
  const padY = compact ? 30 : 46;
  const vb = `${-padX * 0.7} ${-padY * 0.75} ${plan.widthInches + padX * 1.9} ${
    plan.heightInches + padY * 1.9
  }`;

  const bg = paper ? "#FFFFFF" : "#0D0F14";
  const slab = paper ? "#FFFFFF" : "#12151C";
  const wallStroke = paper ? "#000000" : "#DCE3EE";
  const wallExtFill = paper ? "#000000" : "#1F2633";
  const wallFill = paper ? "#111111" : "#2D3647";
  const labelCol = paper ? "#18181B" : "#B5BFCF";
  const subCol = paper ? "#71717A" : "#647084";

  return (
    <svg
      viewBox={vb}
      className="h-full w-full"
      style={{ background: bg }}
      aria-label={`${plan.name} architectural floor plan preview`}
    >
      <SiteContext plan={plan} isPaper={paper} />

      <rect x={0} y={0} width={plan.widthInches} height={plan.heightInches} fill={slab} />

      {/* Pure monochrome room fills (white habitable, subtle grey wet zones) */}
      {plan.rooms.map((room) => {
        const pts = room.polygon.map((p) => `${p.x},${p.y}`).join(" ");
        const isWet = room.type === "bathroom" || room.type === "kitchen";
        return (
          <polygon
            key={room.id}
            points={pts}
            fill={
              paper
                ? isWet
                  ? "#F2F3F5"
                  : "#FFFFFF"
                : isWet
                ? "#151923"
                : "#12151C"
            }
          />
        );
      })}

      {/* Fixtures */}
      <ArchitecturalFixtures plan={plan} printLightMode={paper} />

      {/* Seamless solid black walls */}
      {plan.walls.map((w) => (
        <path
          key={`o-${w.id}`}
          d={wallQuad(w)}
          fill={wallStroke}
          stroke={wallStroke}
          strokeWidth={w.isExterior ? 1.4 : 1.0}
        />
      ))}
      {plan.walls.map((w) => (
        <path
          key={`f-${w.id}`}
          d={wallQuad(w)}
          fill={w.isExterior ? wallExtFill : wallFill}
        />
      ))}

      {/* Windows */}
      {windows.map((win) => {
        const isHoriz = Math.abs(win.y2 - win.y1) < 0.1;
        const glass = win.isEgress ? "#10B981" : paper ? "#475569" : "#94A3B8";
        return (
          <g key={win.id}>
            <line x1={win.x1} y1={win.y1} x2={win.x2} y2={win.y2} stroke={slab} strokeWidth={7.5} />
            {isHoriz ? (
              <>
                <line x1={win.x1} y1={win.y1 - 1.1} x2={win.x2} y2={win.y2 - 1.1} stroke={glass} strokeWidth={0.9} />
                <line x1={win.x1} y1={win.y1 + 1.1} x2={win.x2} y2={win.y2 + 1.1} stroke={glass} strokeWidth={0.9} />
              </>
            ) : (
              <>
                <line x1={win.x1 - 1.1} y1={win.y1} x2={win.x2 - 1.1} y2={win.y2} stroke={glass} strokeWidth={0.9} />
                <line x1={win.x1 + 1.1} y1={win.y1} x2={win.x2 + 1.1} y2={win.y2} stroke={glass} strokeWidth={0.9} />
              </>
            )}
          </g>
        );
      })}

      {/* Doors */}
      {plan.doors.map((door) => {
        const g = doorGeomMap.get(door.id);
        if (!g) return null;
        const hasV = report.violations.some((v) => v.entityId === door.id);
        const col = hasV ? "#F43F5E" : door.isExit ? "#10B981" : wallStroke;
        return (
          <g key={door.id}>
            <line x1={g.jambStart.x} y1={g.jambStart.y} x2={g.jambEnd.x} y2={g.jambEnd.y} stroke={slab} strokeWidth={8} />
            {door.type === "hinged" ? (
              <>
                <path
                  d={doorArc(g.hingePoint, g.jambEnd, g.leafEndOpen, door.width)}
                  fill="none"
                  stroke={hasV ? "#F43F5E" : paper ? "#64748B" : "#586377"}
                  strokeWidth={0.7}
                />
                <line x1={g.hingePoint.x} y1={g.hingePoint.y} x2={g.leafEndOpen.x} y2={g.leafEndOpen.y} stroke={col} strokeWidth={2.2} />
              </>
            ) : (
              <line x1={g.jambStart.x} y1={g.jambStart.y} x2={g.jambEnd.x} y2={g.jambEnd.y} stroke={col} strokeWidth={2} strokeDasharray="4 2" />
            )}
          </g>
        );
      })}

      {/* ADA Turning Circles */}
      {report.adaCircles.map((c) => {
        const col = c.compliant ? "#10B981" : "#F43F5E";
        return (
          <g key={c.roomId}>
            <circle
              cx={c.center.x}
              cy={c.center.y}
              r={c.requiredRadius}
              fill={col}
              fillOpacity={0.09}
              stroke={col}
              strokeWidth={1.4}
              strokeDasharray={c.compliant ? "none" : "4 2.5"}
            />
            {!compact && (
              <g transform={`translate(${c.center.x}, ${c.center.y})`}>
                <rect
                  x={-22}
                  y={-6}
                  width={44}
                  height={12}
                  rx={2}
                  fill={paper ? "#FFFFFF" : "#0D0F14"}
                  stroke={col}
                  strokeWidth={0.75}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={col}
                  fontSize={5.5}
                  fontFamily="var(--font-geist-mono), monospace"
                  fontWeight={700}
                >
                  {c.compliant
                    ? `${(c.actualRadius * 2).toFixed(0)}" Ø ✓`
                    : `${(c.actualRadius * 2).toFixed(0)}" / 60"`}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Governing Egress Path */}
      {!compact &&
        report.egressPaths
          .slice()
          .sort((a, b) => b.lengthInches - a.lengthInches)
          .slice(0, 1)
          .map((ep) => (
            <path
              key={ep.roomId}
              d={ep.points
                .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(" ")}
              fill="none"
              stroke="#10B981"
              strokeWidth={1.2}
              strokeDasharray="4.5 3.5"
              strokeOpacity={0.68}
            />
          ))}

      {/* Room labels in full hero view (anchored in clean open floor space) */}
      {!compact &&
        plan.rooms.map((room) => {
          if (room.type === "bathroom") return null;
          const c = polygonCentroid(room.polygon);
          const xs = room.polygon.map((p) => p.x);
          const ys = room.polygon.map((p) => p.y);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          let lx = c.x;
          let ly = c.y - 2;
          if (room.type === "living") ly = maxY - 14;
          else if (room.type === "bedroom") {
            lx = minX + (maxX - minX) * 0.66;
            ly = minY + 16;
          } else if (room.type === "kitchen") {
            lx = minX + Math.min(36, (maxX - minX) * 0.38);
            ly = minY + (maxY - minY) * 0.56;
          } else if (room.type === "dining" && plan.occupancy === "residential") {
            lx = minX + (maxX - minX) * 0.52;
            ly = minY + 26;
          }
          return (
            <g key={`lbl-${room.id}`}>
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fill={labelCol}
                stroke={paper ? "#FFFFFF" : slab}
                strokeWidth={2.5}
                paintOrder="stroke"
                fontSize={5.8}
                fontWeight={700}
                letterSpacing="0.08em"
                className="uppercase"
              >
                {room.name}
              </text>
              <text
                x={lx}
                y={ly + 7}
                textAnchor="middle"
                fill={subCol}
                fontSize={4.8}
                fontFamily="var(--font-geist-mono), monospace"
              >
                {Math.round(polygonAreaSqFeet(room.polygon))} SF
              </text>
            </g>
          );
        })}

      {/* Exterior dimension labels in hero */}
      {!compact && (
        <g>
          <line x1={0} y1={-15} x2={plan.widthInches} y2={-15} stroke={subCol} strokeWidth={0.6} />
          <text
            x={plan.widthInches / 2}
            y={-18}
            textAnchor="middle"
            fill={labelCol}
            fontSize={6.2}
            fontFamily="var(--font-geist-mono), monospace"
          >
            {formatInchesToFeetInches(plan.widthInches)}
          </text>
        </g>
      )}
    </svg>
  );
}

const CAPABILITIES = [
  {
    index: "01",
    icon: DraftingCompass,
    title: "Deterministic 2D Geometry",
    body: "Zero hallucinated measurements. Polylabel quadtree 60-inch ADA turning circles, door clear widths, 90° swing-arc collision checks, corridor pinch points, and 6-inch A* egress travel paths solve synchronously in under 10ms.",
  },
  {
    index: "02",
    icon: Scale,
    title: "Ordinance-to-Rule Compiler",
    body: "Paste local municipal amendments or zoning paragraphs. Powered by Meta Muse AI via the Vercel AI SDK, Datum compiles prose into typed, executable CodeRule objects with section citations and audits your plan immediately.",
  },
  {
    index: "03",
    icon: SlidersHorizontal,
    title: "Minimum-Cost Remediation",
    body: "Ask Architect Copilot to reach 100% compliance with minimal demolition. Inspect ranked cost estimates, preview structural vs. hardware trade-offs, and apply atomic patches with single-step undo.",
  },
  {
    index: "04",
    icon: FileCheck2,
    title: "Permit Pre-Flight Package",
    body: "Switch seamlessly between Dark Studio CAD and Architectural Vellum Paper sheets, then export a print-ready compliance PDF, annotated vector SVG, or structured audit JSON.",
  },
];

export function LandingPage() {
  const [heroStage, setHeroStage] = React.useState<"baseline" | "wall_shift" | "compliant">(
    "baseline"
  );
  const [paperMode, setPaperMode] = React.useState(true);

  const heroPlan = React.useMemo(() => {
    const base = structuredClone(RESIDENTIAL_ADU_PRESET);
    if (heroStage === "baseline") return base;
    if (heroStage === "wall_shift") {
      return applyPlanPatch(base, {
        type: "move_wall",
        wallId: "w-bath-e",
        dx: 8,
        dy: 0,
      });
    }
    const baseAudit = runDeterministicAudit(base, DEFAULT_CODE_RULES);
    const patches = baseAudit.violations
      .map((v) => v.suggestedPatch)
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    return applyPlanPatches(base, patches);
  }, [heroStage]);

  const heroAudit = React.useMemo(
    () => runDeterministicAudit(heroPlan, DEFAULT_CODE_RULES),
    [heroPlan]
  );

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-[#F2F4F8]">
      {/* Minimal Architectural Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0A0B0E]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-6 items-center justify-center rounded-[5px] bg-white/[0.08] text-white">
              <svg
                viewBox="0 0 20 20"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <rect x="3.5" y="3.5" width="13" height="13" rx="1.5" />
                <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3" />
                <circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              Datum
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-xs text-[#8B93A3] md:flex">
            <a href="#capabilities" className="transition-colors hover:text-white">
              Engine
            </a>
            <a href="#presets" className="transition-colors hover:text-white">
              Floor Plans
            </a>
            <a href="#workflow" className="transition-colors hover:text-white">
              Workflow
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="default">
              <Link href="/studio">
                Open Workstation
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="relative border-b border-white/[0.07]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
          {/* Left Copy Column */}
          <div className="flex flex-col lg:col-span-5">
            <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1 font-mono text-[10.5px] text-[#9AA3B2]">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              IBC 2024 · IRC · ADA 2010 · META MUSE AI
            </div>

            <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl sm:leading-[1.06]">
              Spatial building-code verification at 60fps.
            </h1>

            <p className="mt-5 text-[15px] leading-relaxed text-[#8B93A3]">
              Datum pairs a deterministic 2D computational geometry engine with
              an agentic regulatory layer. Drag partition walls, measure clear
              openings, compile municipal ordinances, and resolve ADA and egress
              deficiencies before plan check.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" variant="default" className="h-10 px-5 text-xs">
                <Link href="/studio">
                  Launch CAD Workstation
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-10 px-4 text-xs">
                <Link href="/studio?preset=corner-cafe">
                  Inspect Corner Cafe Plan
                </Link>
              </Button>
            </div>

            {/* Quiet engineering telemetry strip */}
            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/[0.07] pt-6">
              <div>
                <div className="font-mono text-base font-semibold text-white">
                  &lt; 10ms
                </div>
                <div className="mt-0.5 text-[11px] text-[#6D7687]">
                  Live geometry audit
                </div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold text-white">
                  0.25&quot;
                </div>
                <div className="mt-0.5 text-[11px] text-[#6D7687]">
                  Polylabel precision
                </div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold text-white">
                  1:1
                </div>
                <div className="mt-0.5 text-[11px] text-[#6D7687]">
                  Undoable CAD patches
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Interactive Architectural Sheet */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#111318] shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
              {/* Interactive Sheet Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`size-2 rounded-full ${
                      heroAudit.violations.length === 0
                        ? "bg-emerald-400"
                        : "bg-rose-500"
                    }`}
                  />
                  <span className="font-mono text-xs font-semibold text-white">
                    {heroAudit.score}%
                  </span>
                  <span className="text-xs text-[#8B93A3]">
                    {heroAudit.violations.length === 0
                      ? "Permit ready · 0 violations"
                      : `${heroAudit.criticalCount} critical violation${
                          heroAudit.criticalCount === 1 ? "" : "s"
                        }`}
                  </span>
                </div>

                {/* Paper / Dark Sheet Toggle */}
                <div className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0B0E] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPaperMode(true)}
                    className={`flex items-center gap-1 rounded px-2 py-0.5 cursor-pointer ${
                      paperMode
                        ? "bg-white/[0.12] font-medium text-white"
                        : "text-[#7A8394] hover:text-white"
                    }`}
                  >
                    <Sun className="size-3" />
                    Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperMode(false)}
                    className={`flex items-center gap-1 rounded px-2 py-0.5 cursor-pointer ${
                      !paperMode
                        ? "bg-white/[0.12] font-medium text-white"
                        : "text-[#7A8394] hover:text-white"
                    }`}
                  >
                    <Moon className="size-3" />
                    Dark
                  </button>
                </div>
              </div>

              {/* Live SVG Architectural Viewport */}
              <div className="aspect-[16/11] w-full">
                <LiveArchitecturalPreview plan={heroPlan} paper={paperMode} />
              </div>

              {/* Interactive Live Remediation State Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0D0F14] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "baseline", label: "Baseline (4 issues)" },
                      { id: "wall_shift", label: 'Shift Bath Wall +8" E' },
                      { id: "compliant", label: "Full Remediation (100%)" },
                    ] as const
                  ).map((step) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setHeroStage(step.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        heroStage === step.id
                          ? "bg-[#F2F4F8] text-[#0A0B0E]"
                          : "bg-white/[0.04] text-[#9AA3B2] hover:bg-white/[0.08] hover:text-white"
                      }`}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>

                <Link
                  href="/studio"
                  className="font-mono text-[11px] text-[#9AA3B2] transition-colors hover:text-white"
                >
                  Edit live →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Index */}
      <section id="capabilities" className="border-b border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#6D7687]">
                Architecture
              </div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Built like a drafting instrument, not a chatbot.
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-[#7A8394]">
              Every inch is verified deterministically in TypeScript before the
              AI layer proposes structural or hardware fixes.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] md:grid-cols-2">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.index}
                  className="flex flex-col justify-between bg-[#0E1015] p-7"
                >
                  <div>
                    <div className="mb-5 flex items-center justify-between">
                      <span className="font-mono text-xs text-[#636C7D]">
                        {cap.index}
                      </span>
                      <Icon className="size-4 text-[#9AA3B2]" />
                    </div>
                    <h3 className="text-base font-medium text-white">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#848E9F]">
                      {cap.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live Preset Gallery */}
      <section id="presets" className="border-b border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#6D7687]">
                Sample Sheets
              </div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Open a floor plan directly in the studio.
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {PRESETS.map((preset) => {
              const audit = runDeterministicAudit(preset, DEFAULT_CODE_RULES);
              const sqFt = Math.round(
                (preset.widthInches * preset.heightInches) / 144
              );
              return (
                <Link
                  key={preset.id}
                  href={`/studio?preset=${preset.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111318] transition-colors hover:border-white/[0.2]"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-white/[0.07]">
                    <LiveArchitecturalPreview plan={preset} paper compact />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-white">
                          {preset.name}
                        </span>
                        <span className="font-mono text-[10.5px] uppercase text-[#7A8394]">
                          {sqFt.toLocaleString()} SF · {preset.occupancy}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#7A8394]">
                        {preset.subtitle}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3.5 text-xs">
                      <span className="flex items-center gap-1.5 font-mono text-[11px] text-rose-400">
                        <span className="size-1.5 rounded-full bg-rose-500" />
                        {audit.criticalCount} planted violations
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#C7CEDB] transition-transform group-hover:translate-x-0.5 group-hover:text-white">
                        Open
                        <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow & Keyboard Ergonomics Footer */}
      <section id="workflow" className="mx-auto max-w-6xl px-6 py-20">
        <div className="flex flex-col items-start justify-between gap-8 rounded-xl border border-white/[0.08] bg-[#111318] p-8 sm:flex-row sm:items-center sm:p-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="size-3.5" />
              Ready for permit pre-flight review
            </div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
              Start auditing your floor plan in seconds.
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#7A8394]">
              <span>V · Select &amp; Move Walls</span>
              <span>M · Measure</span>
              <span>F · Fit Sheet</span>
              <span>⌘Z · Atomic Undo</span>
            </div>
          </div>

          <Button asChild size="lg" variant="default" className="h-10 shrink-0 px-5 text-xs">
            <Link href="/studio">
              Launch Workstation
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] pt-6 text-xs text-[#5E6778]">
          <span>DATUM — Spatial Building-Code &amp; ADA Compliance Workstation</span>
          <span className="font-mono text-[11px]">
            Next.js 16 · Deterministic 2D Geometry · Vercel AI SDK · Meta Muse AI
          </span>
        </footer>
      </section>
    </div>
  );
}
