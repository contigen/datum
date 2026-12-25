"use client";

import * as React from "react";
import type { AuditReport, LayerVisibility } from "@/lib/types";

interface ViolationOverlayProps {
  report: AuditReport;
  layers: LayerVisibility;
  selectedViolationId: string | null;
  printLightMode?: boolean;
  showAllCallouts?: boolean;
  onSelectViolation?: (violationId: string) => void;
}

export function ViolationOverlay({
  report,
  layers,
  selectedViolationId,
  printLightMode = false,
  showAllCallouts = false,
  onSelectViolation,
}: ViolationOverlayProps) {
  const rose = printLightMode ? "#DC2626" : "#FB7185";
  const roseStrong = printLightMode ? "#DC2626" : "#F43F5E";
  const emerald = printLightMode ? "#059669" : "#34D399";
  const amber = printLightMode ? "#D97706" : "#FBBF24";
  const sky = printLightMode ? "#0284C7" : "#38BDF8";
  const pillBg = printLightMode ? "#FFFFFF" : "#101218";
  const pinText = "#FFFFFF";

  // Show all non-compliant egress paths plus the single governing (longest) compliant path
  const visibleEgressPaths = React.useMemo(() => {
    const failing = report.egressPaths.filter((ep) => !ep.compliant);
    const compliant = report.egressPaths
      .filter((ep) => ep.compliant)
      .sort((a, b) => b.lengthInches - a.lengthInches);
    return compliant.length > 0 ? [...failing, compliant[0]] : failing;
  }, [report.egressPaths]);

  return (
    <g className="pointer-events-none">
      {/* 1. Governing A* Egress Travel Vector */}
      {layers.egressPaths &&
        visibleEgressPaths.map((ep) => {
          if (ep.points.length < 2) return null;
          const d = ep.points
            .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(" ");
          const color = ep.compliant ? emerald : roseStrong;
          const origin = ep.points[0];

          return (
            <g key={`egress-${ep.roomId}`}>
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={ep.compliant ? 1.15 : 1.9}
                strokeDasharray="4.5 3.5"
                strokeOpacity={ep.compliant ? 0.62 : 0.92}
                className={printLightMode ? undefined : "cad-egress-flow"}
              />
              <circle
                cx={origin.x}
                cy={origin.y}
                r={2.5}
                fill={pillBg}
                stroke={color}
                strokeWidth={1.3}
              />
              <g transform={`translate(${origin.x + 28}, ${origin.y + 0.5})`}>
                <rect
                  x={-22}
                  y={-5.5}
                  width={44}
                  height={11}
                  rx={2}
                  fill={pillBg}
                  fillOpacity={0.94}
                  stroke={color}
                  strokeOpacity={0.5}
                  strokeWidth={0.65}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={color}
                  fontSize={5.2}
                  fontFamily="var(--font-geist-mono), monospace"
                  fontWeight={600}
                >
                  {(ep.lengthInches / 12).toFixed(1)} ft
                </text>
              </g>
            </g>
          );
        })}

      {/* 2. ADA 60" Turning Space Circles */}
      {layers.adaCircles &&
        report.adaCircles.map((circle) => {
          const color = circle.compliant ? emerald : rose;
          const strokeCol = circle.compliant ? emerald : roseStrong;
          const dia = (circle.actualRadius * 2).toFixed(0);
          const reqDia = (circle.requiredRadius * 2).toFixed(0);

          return (
            <g key={`ada-${circle.roomId}`}>
              {/* Required 60" target circle with diagonal redline hatch when non-compliant */}
              <circle
                cx={circle.center.x}
                cy={circle.center.y}
                r={circle.requiredRadius}
                fill={
                  circle.compliant
                    ? emerald
                    : printLightMode
                    ? roseStrong
                    : "url(#cad-redline-hatch)"
                }
                fillOpacity={circle.compliant ? 0.07 : printLightMode ? 0.08 : 1}
                stroke={strokeCol}
                strokeWidth={circle.compliant ? 1.15 : 1.35}
                strokeDasharray={circle.compliant ? "none" : "4 2.5"}
                className={
                  !circle.compliant && !printLightMode
                    ? "cad-violation-pulse"
                    : undefined
                }
              />

              {/* Inscribed clear space circle */}
              {!circle.compliant && (
                <circle
                  cx={circle.center.x}
                  cy={circle.center.y}
                  r={circle.actualRadius}
                  fill="none"
                  stroke={rose}
                  strokeWidth={0.75}
                  strokeOpacity={0.65}
                />
              )}

              {/* Subtle precision diameter crosshair */}
              <line
                x1={circle.center.x - circle.actualRadius}
                y1={circle.center.y}
                x2={circle.center.x + circle.actualRadius}
                y2={circle.center.y}
                stroke={color}
                strokeWidth={0.5}
                strokeOpacity={0.5}
              />
              <line
                x1={circle.center.x}
                y1={circle.center.y - 3.5}
                x2={circle.center.x}
                y2={circle.center.y + 3.5}
                stroke={color}
                strokeWidth={0.5}
                strokeOpacity={0.5}
              />

              {/* Compact center readout */}
              <g transform={`translate(${circle.center.x}, ${circle.center.y})`}>
                <rect
                  x={-22}
                  y={-5.8}
                  width={44}
                  height={11.6}
                  rx={2}
                  fill={pillBg}
                  fillOpacity={0.96}
                  stroke={strokeCol}
                  strokeOpacity={0.55}
                  strokeWidth={0.65}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={color}
                  fontSize={5.3}
                  fontFamily="var(--font-geist-mono), monospace"
                  fontWeight={600}
                >
                  {circle.compliant ? `${dia}" Ø ✓` : `${dia}" / ${reqDia}"`}
                </text>
              </g>
            </g>
          );
        })}

      {/* 3. Synced Numbered Architectural Redline Pins (1..N) — Clean & Non-Overlapping */}
      {report.violations.map((v, index) => {
        const num = index + 1;
        const isSelected = v.id === selectedViolationId;
        const color = v.severity === "critical" ? rose : amber;
        const strokeCol = v.severity === "critical" ? roseStrong : amber;

        // Compute pin placement so it never overlaps room labels
        let pinPos = v.focusPoint;
        if (v.geometry.type === "circle") {
          pinPos = {
            x: v.geometry.center.x + v.geometry.actualRadius * 0.72,
            y: v.geometry.center.y - v.geometry.actualRadius * 0.72,
          };
        } else if (v.geometry.type === "segment") {
          pinPos = {
            x: (v.geometry.from.x + v.geometry.to.x) / 2,
            y: (v.geometry.from.y + v.geometry.to.y) / 2,
          };
        } else if (v.geometry.type === "point") {
          pinPos = {
            x: v.geometry.position.x,
            y: v.geometry.position.y,
          };
        }

        return (
          <g
            key={v.id}
            className={
              onSelectViolation ? "pointer-events-auto cursor-pointer" : undefined
            }
            onClick={(e) => {
              if (!onSelectViolation) return;
              e.stopPropagation();
              onSelectViolation(v.id);
            }}
          >
            {/* Architectural pinch / narrow door span line */}
            {v.geometry.type === "segment" && (
              <g>
                <line
                  x1={v.geometry.from.x}
                  y1={v.geometry.from.y}
                  x2={v.geometry.to.x}
                  y2={v.geometry.to.y}
                  stroke={strokeCol}
                  strokeWidth={1.6}
                  className={printLightMode ? undefined : "cad-violation-pulse"}
                />
                <circle
                  cx={v.geometry.from.x}
                  cy={v.geometry.from.y}
                  r={1.8}
                  fill={strokeCol}
                />
                <circle
                  cx={v.geometry.to.x}
                  cy={v.geometry.to.y}
                  r={1.8}
                  fill={strokeCol}
                />
              </g>
            )}

            {/* Door swing collision ring */}
            {v.geometry.type === "arc" && v.geometry.collisionPoint && (
              <circle
                cx={v.geometry.collisionPoint.x}
                cy={v.geometry.collisionPoint.y}
                r={10}
                fill={roseStrong}
                fillOpacity={0.16}
                stroke={roseStrong}
                strokeWidth={1.1}
                className={printLightMode ? undefined : "cad-violation-pulse"}
              />
            )}

            {/* Numbered Redline Pin synced 1:1 with Violations panel */}
            <g transform={`translate(${pinPos.x}, ${pinPos.y})`}>
              {isSelected && !printLightMode && (
                <circle
                  r={11.5}
                  fill="none"
                  stroke={sky}
                  strokeWidth={1.1}
                  strokeDasharray="2.5 2"
                />
              )}
              <circle
                r={6.2}
                fill={strokeCol}
                stroke={pillBg}
                strokeWidth={1.2}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill={pinText}
                fontSize={5.8}
                fontFamily="var(--font-geist-mono), monospace"
                fontWeight={700}
              >
                {num}
              </text>

              {/* Show detailed measurement callout pill cleanly ONLY when selected (or in static print report) */}
              {(isSelected || showAllCallouts) && (
                <g transform="translate(0, -13)">
                  <rect
                    x={-30}
                    y={-6}
                    width={60}
                    height={12}
                    rx={2.5}
                    fill={pillBg}
                    fillOpacity={0.97}
                    stroke={strokeCol}
                    strokeWidth={0.75}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={color}
                    fontSize={5.2}
                    fontFamily="var(--font-geist-mono), monospace"
                    fontWeight={600}
                  >
                    {v.geometry.type === "arc"
                      ? "SWING HIT"
                      : v.unit === "bool"
                      ? "NO EGRESS"
                      : `${v.measuredValue.toFixed(0)}" < ${v.requiredValue}"`}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}
